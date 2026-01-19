-- Make clerk-ids bucket public so admin can view uploaded documents
UPDATE storage.buckets SET public = true WHERE id = 'clerk-ids';

-- Add RLS policy to allow admin to view all clerk ID documents
CREATE POLICY "Admins can view all clerk IDs"
ON storage.objects
FOR SELECT
USING (bucket_id = 'clerk-ids' AND public.has_role(auth.uid(), 'admin'));

-- Allow users to view their own clerk ID
CREATE POLICY "Users can view their own clerk ID"
ON storage.objects
FOR SELECT
USING (bucket_id = 'clerk-ids' AND auth.uid()::text = (storage.foldername(name))[1]);