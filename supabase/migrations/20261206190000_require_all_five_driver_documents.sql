-- Require all five driver identity and vehicle documents before a driver can submit an offer.
-- This migration is staged for review; it is NOT applied to the production database.
DROP POLICY IF EXISTS negotiations_insert_self ON public.negotiations;

CREATE POLICY negotiations_insert_self ON public.negotiations
FOR INSERT TO authenticated
WITH CHECK (
  proposer_id = (SELECT auth.uid())
  AND status = 'pending'
  AND EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = (SELECT auth.uid())
      AND p.role = 'driver'
  )
  AND (
    SELECT count(DISTINCT d.document_type)
    FROM public.driver_documents d
    WHERE d.driver_id = (SELECT auth.uid())
      AND d.review_status = 'verified'
      AND d.document_type IN (
        'رخصة السياقة',
        'البطاقة الوطنية CIN',
        'البطاقة الرمادية للمركبة',
        'التأمين',
        'الفحص التقني'
      )
  ) = 5
  AND EXISTS (
    SELECT 1
    FROM public.cargos c
    WHERE c.id = negotiations.cargo_id
      AND c.status = 'open'
      AND c.owner_id <> (SELECT auth.uid())
  )
);
