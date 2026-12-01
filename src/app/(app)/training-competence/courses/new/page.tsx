"use client";
import { recordHref } from "@/lib/resource-links";
import { BackButton } from "@/components/ui/back-button";

import { PageHeading } from "@/components/ui/page-heading";


import { useRouter } from 'next/navigation';
import { CourseForm, type CourseFormValues } from "@/components/training-competence/course-form";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/auth-context';
import { db } from '@/lib/supabase/client';
import { collection, addDoc, Timestamp } from '@/lib/supabase/records';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { TrainingCourse } from '@/lib/types';
import { ArrowLeft, BookOpen } from 'lucide-react';

const COURSES_COLLECTION = 'trainingCourses';

export default function NewCoursePage() {
  const router = useRouter();
  const { toast } = useToast();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const addCourseMutation = useMutation({
    mutationFn: async (newCourseData: CourseFormValues) => { // CourseFormValues is Omit<TrainingCourse, 'id' | 'userId'>
      if (!user?.uid) throw new Error("User not authenticated.");
      return addDoc(collection(db, COURSES_COLLECTION), { ...newCourseData, userId: user.uid });
    },
    onSuccess: (savedRecord) => {
      queryClient.invalidateQueries({ queryKey: [COURSES_COLLECTION, user?.uid] });
      toast({ title: "Course Created", description: "The new training course has been added." });
      router.push(recordHref("trainingCourses", savedRecord.id));
    },
    onError: (e: Error) => toast({ title: "Error Creating Course", description: e.message, variant: "destructive" }),
  });

  const handleSaveCourse = (data: CourseFormValues) => {
    addCourseMutation.mutate(data);
  };

  const handleCancel = () => {
    router.push('/training-competence/courses');
  };

  return (
    <div className="space-y-6">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
            <BackButton onClick={handleCancel} label="Back to Course Catalog" />
            <PageHeading className="flex items-center gap-2">
                 Add New Training Course
            </PageHeading>
        </div>
      <Card className="shadow-card">
        <CardHeader>
          <CardDescription>
            Define the details for the new training course below.
          </CardDescription>
        </CardHeader>
        <CourseForm 
          onSave={handleSaveCourse} 
          onCancel={handleCancel} 
          isSubmitting={addCourseMutation.isPending}
        />
      </Card>
    </div>
  );
}
