export type NewsRow = {
  id: string;
  title: string;
  summary?: string | null;
  content?: string;
  category?: string;
  image_url?: string | null;
  video_url?: string | null;
  source_url?: string | null;
  is_breaking?: boolean;
  show_polling?: boolean;
  reader_count?: number;
  published_at: string;
  vote_a_count?: number;
  vote_b_count?: number;
  vote_a_label?: string | null;
  vote_b_label?: string | null;
};

export type NewsDraftRow = {
  id: string;
  raw_input: string;
  /** Makine ham gövde (orijinal metin), wire dışı düz metin */
  raw_content?: string | null;
  editorial_title: string | null;
  editorial_summary: string | null;
  editorial_body: string | null;
  /** AI elit özeti (ör. iki cümle); varsa panel sağ tarafı buradan doldurur */
  editorial_content?: string | null;
  /** App başlık altı pırlanta özet (AI çift çıktı) */
  app_summary?: string | null;
  /** Sosyal elite şablon manşeti */
  social_headline?: string | null;
  image_url: string | null;
  /** Kaynaktan cekilen veya panelde secilen video URL */
  video_url?: string | null;
  /** Kaynaktan gelen ham video URL */
  raw_video_url?: string | null;
  /** Kaynak yayın adı (RSS / scraper) */
  source_label?: string | null;
  /** Orijinal makale URL */
  source_url?: string | null;
  /** Kaynaktan çekilen ham görsel */
  raw_image_url?: string | null;
  /** AI / scraper tarafindan bulunan alternatif gorseller (JSON) */
  image_alternatives?: string[] | null;
  category: string;
  status: string;
  /** Scraper Night Watchman telemetri (043 migration). */
  scraper_confidence?: number | null;
  auto_publish_eligible?: boolean | null;
  created_by: string;
  published_news_id: string | null;
  published_at?: string | null;
  created_at: string;
  updated_at: string;
};

export type StockGameRow = {
  id: string;
  symbol: string;
  display_name: string;
  ref_price: number;
  close_price: number | null;
  result: 'up' | 'down' | null;
  date: string;
  closes_at: string | null;
};

export type LeaderboardRow = {
  id: string;
  user_id: string;
  social_credit: number;
  duel_participation: number;
  discussion_count: number;
  comment_count: number;
  updated_at: string;
};
