'use client';

import React, { useState } from 'react';
import { UseFormReturn } from 'react-hook-form';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Plus, Loader2 } from 'lucide-react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { PartFormData, COUNTRIES } from './part-form-schema';
import type { SupplierRecord } from './part-form-types';

// ---------- Create Supplier Dialog ----------

export interface CreateSupplierDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    form: UseFormReturn<PartFormData>;
    onSupplierCreated: (supplier: SupplierRecord) => void;
}

export function CreateSupplierDialog({
    open,
    onOpenChange,
    form,
    onSupplierCreated,
}: CreateSupplierDialogProps): React.ReactElement {
    const [creatingSup, setCreatingSup] = useState(false);
    const [newSupCode, setNewSupCode] = useState('');
    const [newSupName, setNewSupName] = useState('');
    const [newSupCountry, setNewSupCountry] = useState('Vietnam');
    const [newSupContact, setNewSupContact] = useState('');
    const [newSupEmail, setNewSupEmail] = useState('');
    const [newSupPhone, setNewSupPhone] = useState('');

    const resetFields = () => {
        setNewSupCode('');
        setNewSupName('');
        setNewSupCountry('Vietnam');
        setNewSupContact('');
        setNewSupEmail('');
        setNewSupPhone('');
    };

    const handleOpenChange = (isOpen: boolean) => {
        if (isOpen) {
            resetFields();
        }
        onOpenChange(isOpen);
    };

    const handleCreateSupplier = async () => {
        if (!newSupCode.trim()) { toast.error('Supplier code is required'); return; }
        if (!newSupName.trim()) { toast.error('Supplier name is required'); return; }

        setCreatingSup(true);
        try {
            const res = await fetch('/api/suppliers', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    code: newSupCode.trim(),
                    name: newSupName.trim(),
                    country: newSupCountry || 'Vietnam',
                    contactName: newSupContact.trim() || null,
                    contactEmail: newSupEmail.trim() || null,
                    contactPhone: newSupPhone.trim() || null,
                }),
            });

            if (res.ok) {
                const result = await res.json();
                const newSup = result.data || result;
                toast.success(`Supplier created "${newSup.name}"`);
                onSupplierCreated({ id: newSup.id, name: newSup.name, code: newSup.code });
                form.setValue('primarySupplierId', newSup.id);
                onOpenChange(false);
            } else {
                const err = await res.json();
                toast.error(err.error || err.message || 'Failed to create supplier');
            }
        } catch {
            toast.error('Connection error');
        } finally {
            setCreatingSup(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={handleOpenChange}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <DialogTitle>Create New Supplier</DialogTitle>
                    <DialogDescription>
                        Enter the supplier information. The new supplier will be selected automatically.
                    </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 pt-2">
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label>Supplier Code *</Label>
                            <Input
                                value={newSupCode}
                                onChange={(e) => setNewSupCode(e.target.value)}
                                placeholder="e.g., SUP-001"
                                autoFocus
                            />
                        </div>
                        <div className="space-y-2">
                            <Label>Supplier Name *</Label>
                            <Input
                                value={newSupName}
                                onChange={(e) => setNewSupName(e.target.value)}
                                placeholder="e.g., ABC Company"
                            />
                        </div>
                    </div>
                    <div className="space-y-2">
                        <Label>Country *</Label>
                        <Select value={newSupCountry} onValueChange={setNewSupCountry}>
                            <SelectTrigger>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {COUNTRIES.map((c) => (
                                    <SelectItem key={c} value={c}>{c}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                        <div className="space-y-2">
                            <Label>Contact Person</Label>
                            <Input
                                value={newSupContact}
                                onChange={(e) => setNewSupContact(e.target.value)}
                                placeholder="Name"
                            />
                        </div>
                        <div className="space-y-2">
                            <Label>Email</Label>
                            <Input
                                type="email"
                                value={newSupEmail}
                                onChange={(e) => setNewSupEmail(e.target.value)}
                                placeholder="email@..."
                            />
                        </div>
                        <div className="space-y-2">
                            <Label>Phone</Label>
                            <Input
                                value={newSupPhone}
                                onChange={(e) => setNewSupPhone(e.target.value)}
                                placeholder="0..."
                            />
                        </div>
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => onOpenChange(false)}
                            disabled={creatingSup}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            onClick={handleCreateSupplier}
                            disabled={creatingSup || !newSupCode.trim() || !newSupName.trim()}
                        >
                            {creatingSup ? (
                                <>
                                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                    Creating...
                                </>
                            ) : (
                                <>
                                    <Plus className="h-4 w-4 mr-2" />
                                    Create Supplier
                                </>
                            )}
                        </Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}

// ---------- Supplier Picker Dialog ----------

export interface SupplierPickerDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    matchingSuppliers: SupplierRecord[];
    manufacturerName: string;
    form: UseFormReturn<PartFormData>;
    onClose: () => void;
}

export function SupplierPickerDialog({
    open,
    onOpenChange,
    matchingSuppliers,
    manufacturerName,
    form,
    onClose,
}: SupplierPickerDialogProps): React.ReactElement {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <DialogTitle>Select Supplier</DialogTitle>
                    <DialogDescription>
                        There are {matchingSuppliers.length} suppliers matching &quot;{manufacturerName}&quot;. Please select the correct supplier.
                    </DialogDescription>
                </DialogHeader>
                <div className="space-y-2 pt-2">
                    {matchingSuppliers.map((s) => (
                        <button
                            key={s.id}
                            type="button"
                            className="w-full flex items-center justify-between p-3 border rounded-lg hover:bg-accent hover:border-primary transition-colors text-left"
                            onClick={() => {
                                form.setValue('primarySupplierId', s.id);
                                toast.success(`Selected supplier "${s.code} - ${s.name}"`);
                                onClose();
                            }}
                        >
                            <div>
                                <p className="font-medium">{s.name}</p>
                                <p className="text-sm text-muted-foreground">{s.code}</p>
                            </div>
                            <Badge variant="outline">{s.code}</Badge>
                        </button>
                    ))}
                </div>
                <div className="flex justify-end pt-2">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={onClose}
                    >
                        Cancel
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
