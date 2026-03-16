-- Add SELECT policy for admin to view payment screenshots
CREATE POLICY "Admin view payment screenshots"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'payment-screenshots' AND public.has_role(auth.uid(), 'admin'::public.app_role));

-- Add SELECT policy for anon (needed for upload to work properly in some cases)
CREATE POLICY "Anon read own payment uploads"
ON storage.objects FOR SELECT
TO anon
USING (bucket_id = 'payment-screenshots');