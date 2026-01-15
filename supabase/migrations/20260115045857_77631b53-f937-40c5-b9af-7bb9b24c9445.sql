-- Create storage bucket for proofs and documents
INSERT INTO storage.buckets (id, name, public) VALUES ('proofs', 'proofs', true);
INSERT INTO storage.buckets (id, name, public) VALUES ('avatars', 'avatars', true);
INSERT INTO storage.buckets (id, name, public) VALUES ('clerk-ids', 'clerk-ids', false);

-- Storage policies for proofs bucket
CREATE POLICY "Authenticated users can view proofs"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'proofs');

CREATE POLICY "Authenticated users can upload proofs"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'proofs');

-- Storage policies for avatars bucket
CREATE POLICY "Anyone can view avatars"
ON storage.objects FOR SELECT
USING (bucket_id = 'avatars');

CREATE POLICY "Authenticated users can upload avatars"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'avatars' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users can update their own avatar"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'avatars' AND auth.uid()::text = (storage.foldername(name))[1]);

-- Storage policies for clerk-ids bucket (private)
CREATE POLICY "Admins can view clerk IDs"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'clerk-ids' AND public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Clerks can upload their ID"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'clerk-ids' AND auth.uid()::text = (storage.foldername(name))[1]);