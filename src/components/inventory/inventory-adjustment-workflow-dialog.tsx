'use client';

import { Fragment, useCallback, useEffect, useState } from 'react';
import { CheckCircle2, RefreshCw, RotateCcw, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface AdjustmentLine {
  id: string;
  quantity: string | number;
  reasonCode: string | null;
  lotNumber: string | null;
  part: { partNumber: string; name: string };
  fromWarehouse: { code: string; name: string } | null;
  toWarehouse: { code: string; name: string } | null;
}

interface AdjustmentDocument {
  id: string;
  documentNumber: string;
  status: string;
  notes: string | null;
  createdAt: string;
  approvedById: string | null;
  postedAt: string | null;
  lines: AdjustmentLine[];
  _count: { movements: number };
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPosted: () => void;
}

const statusClass: Record<string, string> = {
  DRAFT: 'bg-slate-100 text-slate-700',
  APPROVED: 'bg-blue-100 text-blue-700',
  POSTED: 'bg-emerald-100 text-emerald-700',
  REVERSED: 'bg-amber-100 text-amber-800',
};

export function InventoryAdjustmentWorkflowDialog({ open, onOpenChange, onPosted }: Props) {
  const [documents, setDocuments] = useState<AdjustmentDocument[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);
  const [reverseId, setReverseId] = useState<string | null>(null);
  const [reverseReason, setReverseReason] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/inventory/adjustments?status=ALL', { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to load adjustment documents.');
      setDocuments(result.data?.documents || []);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to load adjustment documents.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  const runAction = async (document: AdjustmentDocument, action: 'approve' | 'post' | 'reverse') => {
    if (action === 'reverse' && reverseReason.trim().length < 3) {
      toast.error('Enter a reversal reason of at least 3 characters.');
      return;
    }
    setActionId(document.id);
    try {
      const response = await fetch(`/api/inventory/adjustments/${document.id}/${action}`, {
        method: 'POST',
        headers: action === 'reverse' ? { 'Content-Type': 'application/json' } : undefined,
        body: action === 'reverse' ? JSON.stringify({ reason: reverseReason.trim() }) : undefined,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || `Unable to ${action} adjustment.`);
      toast.success(
        action === 'approve'
          ? 'Adjustment approved.'
          : action === 'post'
            ? 'Adjustment posted to stock ledger.'
            : 'Adjustment reversed with an immutable reversal document.'
      );
      setReverseId(null);
      setReverseReason('');
      await load();
      if (action === 'post' || action === 'reverse') onPosted();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : `Unable to ${action} adjustment.`);
    } finally {
      setActionId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl">
        <DialogHeader>
          <DialogTitle>Inventory Adjustment Workflow</DialogTitle>
          <DialogDescription>
            Draft adjustments require Manager/Admin approval before they can post to the stock ledger.
          </DialogDescription>
        </DialogHeader>
        <div className="flex justify-end">
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={`mr-2 h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
        <div className="max-h-[60vh] overflow-auto rounded-md border">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-slate-100 text-left text-xs uppercase text-slate-600">
              <tr>
                <th className="px-3 py-2">Document</th>
                <th className="px-3 py-2">Part / LOT</th>
                <th className="px-3 py-2">Adjustment</th>
                <th className="px-3 py-2">Warehouse</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {documents.map((document) => {
                const line = document.lines[0];
                const warehouse = line?.fromWarehouse || line?.toWarehouse;
                return (
                  <Fragment key={document.id}>
                  <tr className="border-t">
                    <td className="px-3 py-2">
                      <div className="font-mono font-medium">{document.documentNumber}</div>
                      <div className="text-xs text-slate-500">{new Date(document.createdAt).toLocaleString()}</div>
                    </td>
                    <td className="px-3 py-2">
                      <div className="font-medium">{line?.part.partNumber}</div>
                      <div className="text-xs text-slate-500">{line?.lotNumber || 'No LOT'}</div>
                    </td>
                    <td className="px-3 py-2">
                      <span className={line?.reasonCode === 'ADD' ? 'text-emerald-700' : 'text-red-700'}>
                        {line?.reasonCode} {String(line?.quantity || '')}
                      </span>
                    </td>
                    <td className="px-3 py-2">{warehouse?.code || '-'}</td>
                    <td className="px-3 py-2">
                      <span className={`rounded-full px-2 py-1 text-xs font-medium ${statusClass[document.status] || 'bg-slate-100'}`}>
                        {document.status}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right">
                      {document.status === 'DRAFT' && (
                        <Button size="sm" variant="outline" disabled={actionId === document.id} onClick={() => void runAction(document, 'approve')}>
                          <CheckCircle2 className="mr-1 h-4 w-4" /> Approve
                        </Button>
                      )}
                      {document.status === 'APPROVED' && (
                        <Button size="sm" disabled={actionId === document.id} onClick={() => void runAction(document, 'post')}>
                          <Upload className="mr-1 h-4 w-4" /> Post
                        </Button>
                      )}
                      {document.status === 'POSTED' && (
                        <Button size="sm" variant="outline" disabled={actionId === document.id} onClick={() => {
                          setReverseId(document.id);
                          setReverseReason('');
                        }}>
                          <RotateCcw className="mr-1 h-4 w-4" /> Reverse
                        </Button>
                      )}
                    </td>
                  </tr>
                  {reverseId === document.id && (
                    <tr className="border-t bg-amber-50">
                      <td colSpan={6} className="px-3 py-3">
                        <div className="flex items-center gap-2">
                          <Input
                            value={reverseReason}
                            onChange={(event) => setReverseReason(event.target.value)}
                            placeholder="Required reversal reason"
                            className="flex-1 bg-white"
                          />
                          <Button size="sm" variant="destructive" disabled={actionId === document.id} onClick={() => void runAction(document, 'reverse')}>
                            Confirm Reversal
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => {
                            setReverseId(null);
                            setReverseReason('');
                          }}>
                            Cancel
                          </Button>
                        </div>
                      </td>
                    </tr>
                  )}
                  </Fragment>
                );
              })}
              {!loading && documents.length === 0 && (
                <tr><td colSpan={6} className="px-3 py-10 text-center text-slate-500">No adjustment documents.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </DialogContent>
    </Dialog>
  );
}
