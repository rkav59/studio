'use client';
import { useCallback, useState } from 'react';
import { useFormContext } from 'react-hook-form';
import { AiDocumentUpload, type AiDocumentUploadProps } from './ai-document-upload';
export function useAiUploads() {
  const [pending,setPending]=useState(0);
  const onUploadBusyChange=useCallback((busy:boolean)=>setPending(count=>Math.max(0,count+(busy?1:-1))),[]);
  return {uploading:pending>0,onUploadBusyChange};
}
export function AiFieldUpload({name,...props}: Omit<AiDocumentUploadProps,'onImport'> & {name:string}) {
  const form=useFormContext<Record<string,string>>();
  return <AiDocumentUpload {...props} disabled={props.disabled||form.formState.isSubmitting} onImport={text=>form.setValue(name,text,{shouldDirty:true,shouldValidate:true})} />;
}
