alter table public.converted_documents
 add column category text not null default 'Other' check(category in ('Investigation report','Incident report','Audit report','Meeting minutes','Certificates','Training records','Risk assessment','Policies and procedures','Inspection report','Permits and approvals','Safety data sheets','Environmental records','Other')),
 add column deleted_at timestamptz,
 add column deleted_by uuid references public.profiles(id);
create index converted_documents_library on public.converted_documents(organization_id,category,created_at desc,id) where deleted_at is null;
create index converted_documents_deleted_by on public.converted_documents(deleted_by);
