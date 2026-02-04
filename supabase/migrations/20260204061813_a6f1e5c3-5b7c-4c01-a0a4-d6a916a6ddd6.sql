-- Create bucket for admin assets (QR codes, etc.)
INSERT INTO storage.buckets (id, name, public)
VALUES ('admin-assets', 'admin-assets', true)
ON CONFLICT (id) DO NOTHING;

-- Allow admins to upload to admin-assets
CREATE POLICY "Admins can upload to admin-assets"
ON storage.objects
FOR INSERT
WITH CHECK (
  bucket_id = 'admin-assets' 
  AND EXISTS (
    SELECT 1 FROM public.user_roles 
    WHERE user_id = auth.uid() AND role = 'admin'
  )
);

-- Allow admins to update admin-assets
CREATE POLICY "Admins can update admin-assets"
ON storage.objects
FOR UPDATE
USING (
  bucket_id = 'admin-assets' 
  AND EXISTS (
    SELECT 1 FROM public.user_roles 
    WHERE user_id = auth.uid() AND role = 'admin'
  )
);

-- Allow admins to delete from admin-assets
CREATE POLICY "Admins can delete from admin-assets"
ON storage.objects
FOR DELETE
USING (
  bucket_id = 'admin-assets' 
  AND EXISTS (
    SELECT 1 FROM public.user_roles 
    WHERE user_id = auth.uid() AND role = 'admin'
  )
);

-- Anyone can view admin-assets (for QR display)
CREATE POLICY "Anyone can view admin-assets"
ON storage.objects
FOR SELECT
USING (bucket_id = 'admin-assets');