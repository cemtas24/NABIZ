-- Soru silme / CASCADE semantiği: haber oyları vs soru yorumları ayrımı (dokümantasyon).
-- Teknik gerçek: pulse_answers + question_comments zaten questions(id) ON DELETE CASCADE.
-- public.votes = news_id üzerinden haber oylarıdır; soru ile FK yoktur.

COMMENT ON TABLE public.votes IS
  'Haber (news_id) A/B oyları. public.questions ile ilişkili değildir; soru silmek bu tabloyu etkilemez.';

COMMENT ON TABLE public.comments IS
  'Tartışma (discussion_id) yorumları. Arena/Nabız soru yorumları public.question_comments üzerindedir ve soru silinince CASCADE ile gider.';
