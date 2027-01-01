-- ==============================================================================
-- PROPOSED READ-ONLY WEBSITE ACCESS MIGRATION (DO NOT APPLY WITHOUT REVIEW)
-- ==============================================================================
-- Purpose:
--   Grant strictly read-only, least-privilege access for the static website
--   generator to approved public women's health articles, categories, authors,
--   and references WITHOUT exposing any private user, cycle, pregnancy,
--   journal, symptom, payment, or unpublished editorial data.
--
-- Instructions:
--   1. Inspect your actual Supabase schema first (table names, column names,
--      existing RLS policies, and storage bucket policies).
--   2. Adjust table/column names below to match your actual schema.
--   3. Review with your security lead before executing in Supabase SQL Editor.
-- ==============================================================================

-- Example: Create a dedicated schema or read-only views for public website content
-- so the `anon` key (or a dedicated read-only role) can ONLY read explicitly
-- selected public columns of website-approved, published articles.

/*
CREATE SCHEMA IF NOT EXISTS public_web;

-- Example read-only view for published, website-approved articles.
-- Replace `articles`, `categories`, `authors` with actual table & column names.
CREATE OR REPLACE VIEW public_web.published_articles
WITH (security_invoker = false) AS
SELECT
  a.id,
  a.slug,
  a.title,
  a.summary,
  a.content_html,
  a.category_slug,
  a.subcategory_slug,
  a.cover_image_url,
  a.cover_image_alt,
  a.author_name,
  a.author_bio,
  a.references_json,
  a.tags,
  a.reading_time_minutes,
  a.published_at,
  a.updated_at,
  a.seo_title,
  a.seo_description
FROM public.articles AS a
WHERE a.status = 'published'
  AND a.is_website_approved = true;

-- Lock down permissions: revoke everything first, then grant SELECT only.
REVOKE ALL ON SCHEMA public_web FROM PUBLIC;
GRANT USAGE ON SCHEMA public_web TO anon;

REVOKE ALL ON public_web.published_articles FROM PUBLIC;
GRANT SELECT ON public_web.published_articles TO anon;

-- Ensure private user health tables keep strict RLS enabled and zero anon access:
-- ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE public.cycle_logs ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE public.pregnancy_records ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE public.symptom_logs ENABLE ROW LEVEL SECURITY;
-- REVOKE ALL ON public.user_profiles, public.cycle_logs, public.pregnancy_records, public.symptom_logs FROM anon;
*/
