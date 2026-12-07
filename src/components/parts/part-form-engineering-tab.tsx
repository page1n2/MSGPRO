'use client';

import React from 'react';
import { useFormContext } from 'react-hook-form';
import {
    FormControl,
    FormDescription,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { RotateCcw } from 'lucide-react';
import { Combobox, ComboboxOption } from '@/components/ui/combobox';
import { PartFormData } from './part-form-schema';
import type { TabSectionProps } from './part-form-types';

export interface PartFormEngineeringTabProps extends TabSectionProps {
    manufacturers: ComboboxOption[];
}

export function PartFormEngineeringTab({
    isSubmitting,
    isTabDirty,
    onResetTab,
    manufacturers,
}: PartFormEngineeringTabProps): React.ReactElement {
    const form = useFormContext<PartFormData>();

    return (
        <div className="space-y-4 mt-4">
            <div className="grid grid-cols-2 gap-4">
                <FormField
                    control={form.control}
                    name="revision"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Revision</FormLabel>
                            <FormControl>
                                <Input placeholder="A" {...field} />
                            </FormControl>
                            <FormDescription>Design revision</FormDescription>
                            <FormMessage />
                        </FormItem>
                    )}
                />

                <FormField
                    control={form.control}
                    name="revisionDate"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Revision Date</FormLabel>
                            <FormControl>
                                <Input type="date" {...field} value={field.value || ''} />
                            </FormControl>
                            <FormDescription>Revision date</FormDescription>
                            <FormMessage />
                        </FormItem>
                    )}
                />
            </div>

            <FormField
                control={form.control}
                name="drawingNumber"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel>Drawing Number</FormLabel>
                        <FormControl>
                            <Input placeholder="DWG-001" {...field} value={field.value || ''} />
                        </FormControl>
                        <FormDescription>Engineering drawing number</FormDescription>
                        <FormMessage />
                    </FormItem>
                )}
            />

            <div className="grid grid-cols-2 gap-4">
                <FormField
                    control={form.control}
                    name="drawingUrl"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Drawing Link</FormLabel>
                            <FormControl>
                                <Input placeholder="https://..." {...field} value={field.value || ''} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />

                <FormField
                    control={form.control}
                    name="datasheetUrl"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Link Datasheet</FormLabel>
                            <FormControl>
                                <Input placeholder="https://..." {...field} value={field.value || ''} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />
            </div>

            <div className="grid grid-cols-2 gap-4">
                <FormField
                    control={form.control}
                    name="manufacturer"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Manufacturer *</FormLabel>
                            <FormControl>
                                <Combobox
                                    options={manufacturers}
                                    value={field.value || ''}
                                    onValueChange={field.onChange}
                                    placeholder="Select manufacturer..."
                                    searchPlaceholder="Search or enter a new name..."
                                    emptyText="No manufacturer found"
                                    allowCreate={true}
                                    createLabel="Create new manufacturer"
                                />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />

                <FormField
                    control={form.control}
                    name="manufacturerPn"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Manufacturer Part Number *</FormLabel>
                            <FormControl>
                                <Input placeholder="MPN" {...field} value={field.value || ''} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />
            </div>

            <FormField
                control={form.control}
                name="lifecycleStatus"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel>Status</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl>
                                <SelectTrigger>
                                    <SelectValue />
                                </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                                <SelectItem value="DEVELOPMENT">Development</SelectItem>
                                <SelectItem value="PROTOTYPE">Prototype</SelectItem>
                                <SelectItem value="ACTIVE">Active</SelectItem>
                                <SelectItem value="PHASE_OUT">Phase Out</SelectItem>
                                <SelectItem value="OBSOLETE">Obsolete</SelectItem>
                                <SelectItem value="EOL">End of Life</SelectItem>
                            </SelectContent>
                        </Select>
                        <FormDescription>Product lifecycle status</FormDescription>
                        <FormMessage />
                    </FormItem>
                )}
            />

            {/* Tab-level actions */}
            <div className="flex justify-end gap-2 pt-4 border-t">
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onResetTab}
                    disabled={!isTabDirty || isSubmitting}
                >
                    <RotateCcw className="h-4 w-4 mr-1" />
                    Reset Tab
                </Button>
            </div>
        </div>
    );
}
