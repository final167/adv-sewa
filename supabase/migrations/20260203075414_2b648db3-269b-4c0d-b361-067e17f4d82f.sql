-- Allow admin to delete advocate payment proofs (for rejection flow)
CREATE POLICY "Admins can delete payment proofs" 
ON public.advocate_payment_proofs 
FOR DELETE 
USING (has_role(auth.uid(), 'admin'::app_role));