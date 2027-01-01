"use client";
import { DeleteConfirmation } from "@/components/ui/delete-confirmation";
import { RecordAction } from "@/components/ui/record-action";
import { RecordName } from "@/components/ui/record-name";
import { SearchField } from "@/components/ui/search-field";
import { cn } from "@/lib/utils";
import { PageHeading } from "@/components/ui/page-heading";
import { ModuleSections } from "@/components/ui/module-sections";


import { PageLoadingSkeleton } from "@/components/ui/page-loading-skeleton";


import { useState, useRef, useMemo } from 'react';
import { Button } from "@/components/ui/button";
import { PlusCircle, Copy, Download } from "lucide-react";
import type { ChecklistTemplate, ChecklistItemTemplate } from "@/lib/types";
import { TemplateForm } from "@/components/checklist-templates/template-form";
import { ChecklistDocumentPreview } from "@/components/checklist-templates/checklist-document-preview";
import { defaultChecklistTemplates } from '@/lib/checklist-templates';
import { useToast } from '@/hooks/use-toast';
import { AlertDialog, AlertDialogTrigger } from "@/components/ui/alert-dialog";

import { useAuth } from '@/contexts/auth-context';
import { db } from '@/lib/supabase/client';
import { collection, query, where, getDocs, addDoc, doc, updateDoc, deleteDoc } from '@/lib/supabase/records';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

const templateViews = [
  { value: "all", label: "All templates" },
  { value: "system", label: "System templates" },
  { value: "custom", label: "Custom templates" },
] as const;
type TemplateView = (typeof templateViews)[number]["value"];

const USER_TEMPLATES_COLLECTION = 'userChecklistTemplates';

export default function ChecklistTemplatesPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [editingTemplate, setEditingTemplate] = useState<ChecklistTemplate | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [templateToCopy, setTemplateToCopy] = useState<ChecklistTemplate | null>(null);
  const [viewingTemplate, setViewingTemplate] = useState<ChecklistTemplate | null>(null);
  const [search, setSearch] = useState("");
  const [view, setView] = useState<TemplateView>("all");
  const previewTrigger = useRef<HTMLButtonElement | null>(null);

  const { data: userTemplates = [], isLoading: isLoadingTemplates, error: templatesError } = useQuery<ChecklistTemplate[]>({
    queryKey: [USER_TEMPLATES_COLLECTION, user?.uid],
    queryFn: async () => {
      if (!user?.uid) return [];
      const q = query(collection(db, USER_TEMPLATES_COLLECTION), where("userId", "==", user.uid));
      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ChecklistTemplate));
    },
    enabled: !!user?.uid,
  });

  const addTemplateMutation = useMutation({
    mutationFn: async (newTemplateData: Omit<ChecklistTemplate, 'id' | 'userId'>) => {
      if (!user?.uid) throw new Error("User not authenticated");
      return addDoc(collection(db, USER_TEMPLATES_COLLECTION), { ...newTemplateData, userId: user.uid });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [USER_TEMPLATES_COLLECTION, user?.uid] });
      toast({ title: "Template Created", description: "New template has been created." });
      setIsFormOpen(false);
      setEditingTemplate(null);
      setTemplateToCopy(null);
    },
    onError: (error: Error) => {
      toast({ title: "Error Creating Template", description: "An unexpected error occurred. Please try again.", variant: "destructive" });
    },
  });

  const updateTemplateMutation = useMutation({
    mutationFn: async (templateToUpdate: ChecklistTemplate) => {
      if (!user?.uid || !templateToUpdate.id) throw new Error("User not authenticated or template ID missing");
      const { id, ...dataToUpdate } = templateToUpdate;
      const templateRef = doc(db, USER_TEMPLATES_COLLECTION, id);
      // Ensure userId is part of the data to prevent accidental updates by other users if rules are loose
      await updateDoc(templateRef, { ...dataToUpdate, userId: user.uid });
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: [USER_TEMPLATES_COLLECTION, user?.uid] });
      toast({ title: "Template Updated", description: `Template "${variables.name}" has been updated.` });
      setIsFormOpen(false);
      setEditingTemplate(null);
      setTemplateToCopy(null);
    },
    onError: (error: Error) => {
      toast({ title: "Error Updating Template", description: "An unexpected error occurred. Please try again.", variant: "destructive" });
    },
  });

  const deleteTemplateMutation = useMutation({
    mutationFn: async (templateId: string) => {
      if (!user?.uid) throw new Error("User not authenticated");
      const templateRef = doc(db, USER_TEMPLATES_COLLECTION, templateId);
      // Add check here: query the doc first to ensure it belongs to the user before deleting, if rules are not strict enough
      await deleteDoc(templateRef);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [USER_TEMPLATES_COLLECTION, user?.uid] });
      toast({ title: "Template Deleted", description: "The custom checklist template has been deleted." });
    },
    onError: (error: Error) => {
      toast({ title: "Error Deleting Template", description: "An unexpected error occurred. Please try again.", variant: "destructive" });
    },
  });


  const allTemplates = useMemo(() => {
    const systemTemplates = defaultChecklistTemplates.map(t => ({ ...t, isSystemDefault: true }));
    const customTemplates = userTemplates.map(t => ({ ...t, isSystemDefault: false }));
    return [...systemTemplates, ...customTemplates];
  }, [userTemplates]);

  const searchQuery = search.trim().toLowerCase();
  const visibleTemplates = allTemplates.filter(template => {
    const matchesView = view === "all" || (view === "system" ? template.isSystemDefault : !template.isSystemDefault);
    return matchesView && template.name.toLowerCase().includes(searchQuery);
  });

  const handleCreateNew = () => {
    setEditingTemplate(null);
    setTemplateToCopy(null);
    setIsFormOpen(true);
  };

  const handleEdit = (template: ChecklistTemplate) => {
    if (template.isSystemDefault) {
        toast({ title: "System Template", description: "System templates cannot be directly edited. Please copy it to create a new custom template.", variant: "default"});
        return;
    }
    setEditingTemplate(template);
    setTemplateToCopy(null);
    setIsFormOpen(true);
  };

  const handleCopy = (template: ChecklistTemplate) => {
    setTemplateToCopy({
      ...template,
      name: `${template.name} (Copy)`,
      id: '', 
      isSystemDefault: false,
    });
    setEditingTemplate(null);
    setIsFormOpen(true);
  };

  const handleDelete = (templateId: string) => {
    deleteTemplateMutation.mutate(templateId);
  };

  const handleSaveTemplate = (data: { name: string; items: ChecklistItemTemplate[] }) => {
    if (editingTemplate && !editingTemplate.isSystemDefault && editingTemplate.id) {
      updateTemplateMutation.mutate({
        ...editingTemplate,
        name: data.name,
        items: data.items.map(item => ({...item, id: item.id || crypto.randomUUID()})),
      });
    } else {
      const newTemplateData = {
        name: data.name,
        items: data.items.map(item => ({...item, id: item.id || crypto.randomUUID()})),
        isSystemDefault: false, 
        // userId will be added by the mutation
      };
      addTemplateMutation.mutate(newTemplateData);
    }
  };

  const handleCancelForm = () => {
    setIsFormOpen(false);
    setEditingTemplate(null);
    setTemplateToCopy(null);
  };
  
  const handleViewTemplate = (template: ChecklistTemplate, trigger: HTMLButtonElement) => {
    previewTrigger.current = trigger;
    setViewingTemplate(template);
  };

  if (isLoadingTemplates) {
    return (
      <div className="flex justify-center items-center h-64">
        <PageLoadingSkeleton />
        <p className="ml-2 text-muted-foreground">Loading templates...</p>
      </div>
    );
  }

  if (isFormOpen) {
    return (
      <TemplateForm
        isSubmitting={addTemplateMutation.isPending || updateTemplateMutation.isPending}
        initialData={editingTemplate || templateToCopy}
        onSave={handleSaveTemplate}
        onCancel={handleCancelForm}
        isEditing={!!editingTemplate}
      />
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex min-w-0 flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <PageHeading>Checklist Template Library</PageHeading>
        <Button onClick={handleCreateNew} className="w-full sm:w-auto">
          <PlusCircle aria-hidden="true" /> Create New Template
        </Button>
      </header>
      <ModuleSections title="Checklist Templates sections" groups={[
        { title: "Template library", links: [
          { label: "Browse checklist templates", href: "#template-library-heading" },
          { label: "Create a checklist template", onSelect: handleCreateNew },
        ] },
        { title: "Downloads", links: [{ label: "Excel checklists", href: "#excel-checklists-heading" }] },
      ]} />

      <section aria-labelledby="template-library-heading" className="min-w-0 space-y-4">
        <h2 id="template-library-heading" className="sr-only">Checklist templates</h2>
        <div className="flex min-w-0 flex-col gap-3 border-y border-border py-3 lg:flex-row lg:items-center lg:justify-between">
          <div role="group" aria-label="Template type" className="flex flex-wrap gap-1 rounded-xl bg-muted p-1">
            {templateViews.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                aria-pressed={view === value}
                className={cn(
                  "min-h-11 rounded-lg px-3 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring",
                  view === value ? "bg-card text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
                onClick={() => setView(value)}
              >
                {label}
              </button>
            ))}
          </div>
          <SearchField
            aria-label="Search checklist templates"
            placeholder="Search template names"
            value={search}
            onChange={event => setSearch(event.target.value)}
            containerClassName="w-full min-w-0 lg:w-72"
          />
        </div>
        {templatesError && (
          <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-destructive">
            <p>Custom templates could not be refreshed.</p>
            <Button variant="outline" onClick={() => void queryClient.refetchQueries({ queryKey: [USER_TEMPLATES_COLLECTION, user?.uid] })}>Retry</Button>
          </div>
        )}
        <p role="status" className="text-sm text-muted-foreground tabular-nums">{visibleTemplates.length} {visibleTemplates.length === 1 ? "template" : "templates"}</p>
        {visibleTemplates.length === 0 ? (
          <p className="py-4 text-muted-foreground">{searchQuery ? "No template names match your search." : view === "custom" ? "No custom templates to show." : "No templates to show."}</p>
        ) : (
        <ul className="divide-y divide-border border-y border-border">
          {visibleTemplates.map(template => (
            <li key={template.id} className="min-w-0 space-y-3 py-4">
              <header>
                <h3 className="flex flex-wrap items-center justify-between gap-3 font-semibold">
                  <RecordName onOpen={event => handleViewTemplate(template, event.currentTarget)}>{template.name}</RecordName>
                  </h3>
                <p className="text-sm text-muted-foreground tabular-nums">{template.isSystemDefault ? "System · Read-only" : "Custom"} · {template.items.length} {template.items.length === 1 ? "question" : "questions"}</p>
              </header>
              <details><summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">Question preview</summary>
                 <div className="text-sm text-muted-foreground">
                    <ul className="list-disc list-inside pl-2 space-y-1">
                        {template.items.slice(0, 5).map(item => (
                            <li key={item.id} className="[overflow-wrap:anywhere]">{item.text}</li>
                        ))}
                        {template.items.length > 5 && <li>...and {template.items.length - 5} more.</li>}
                    </ul>
                 </div>
              </details>
              <div className="flex flex-wrap gap-2">
                
                <Button variant="outline" size="sm" className="min-h-11" onClick={() => handleCopy(template)}>
                  <Copy className="mr-1 h-3 w-3" /> Copy
                </Button>
                {!template.isSystemDefault && (
                  <>
                    <RecordAction action="edit" label={`Edit ${template.name}`} onClick={() => handleEdit(template)} />
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <RecordAction action="delete" label={`Delete ${template.name}`} disabled={deleteTemplateMutation.isPending} loading={deleteTemplateMutation.isPending} done={deleteTemplateMutation.isSuccess} />
                      </AlertDialogTrigger>
                      <DeleteConfirmation title="Are you sure?" onConfirm={() => handleDelete(template.id)} confirmLabel="Delete Template">This action cannot be undone. This will permanently delete the template "{template.name}".</DeleteConfirmation>
                    </AlertDialog>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
        )}
      </section>

      <section aria-labelledby="excel-checklists-heading" className="space-y-2 border-t border-border pt-4">
        <h2 id="excel-checklists-heading" className="type-title">Excel checklists</h2>
        <p className="text-sm text-muted-foreground">Six worksheets covering OH&amp;S, environmental, construction, mining IMS, office safety, and custom inspections.</p>
        <a className="ui-text-link gap-2" href="/downloads/SHEiQpro_Professional_Checklists.xlsx" download="SHEiQpro_Professional_Checklists.xlsx">
          <Download className="size-4" aria-hidden="true" /> Download Excel checklists
        </a>
      </section>

      {viewingTemplate && (
        <ChecklistDocumentPreview
          template={viewingTemplate}
          returnFocusTo={previewTrigger.current}
          onClose={() => setViewingTemplate(null)}
          onCopy={() => {
            handleCopy(viewingTemplate);
            setViewingTemplate(null);
          }}
        />
      )}
    </div>
  );
}

