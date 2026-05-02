-- Clean slate: taslak tablosunu boşalt (geçmiş kirliliği kaldır).
-- Not: Proje tablosu public.news_drafts (kullanıcı metnindeki draft_news ile aynı).

UPDATE public.social_media_contents SET draft_id = NULL WHERE draft_id IS NOT NULL;

TRUNCATE TABLE public.news_drafts RESTART IDENTITY;

COMMENT ON TABLE public.news_drafts IS 'Taslaklar; 040 ile sıfırlandı. Yeni kayıtlar URL unique + merge RPC ile tekil.';
