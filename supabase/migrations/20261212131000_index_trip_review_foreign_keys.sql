CREATE INDEX IF NOT EXISTS trip_reviews_driver_id_idx ON public.trip_reviews (driver_id);
CREATE INDEX IF NOT EXISTS trip_reviews_reviewer_id_idx ON public.trip_reviews (reviewer_id);
