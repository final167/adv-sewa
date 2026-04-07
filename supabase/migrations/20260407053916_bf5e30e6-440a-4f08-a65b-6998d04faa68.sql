-- Allow advocates to delete their own payment proofs (needed for re-upload flow)
CREATE POLICY "Advocates can delete own payment proofs"
ON public.advocate_payment_proofs
FOR DELETE
USING (
  (auth.uid() = uploaded_by)
  AND (EXISTS (
    SELECT 1 FROM orders
    WHERE orders.id = advocate_payment_proofs.order_id
    AND orders.advocate_id = auth.uid()
  ))
);