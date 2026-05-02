# News Scraper (Arena Draft Auto-Fill)

Bu bot haber RSS kaynaklarından başlık + link toplar ve Supabase `news_drafts` tablosuna yazar.

## 1) Gereken ortam değişkenleri

PowerShell örneği:

```powershell
$env:SUPABASE_URL="https://YOUR_PROJECT.supabase.co"
$env:SUPABASE_SERVICE_ROLE_KEY="YOUR_SERVICE_ROLE_KEY"
$env:SCRAPER_CREATED_BY_USER_ID="ADMIN_PUBLIC_USERS_UUID"
```

Opsiyonel:

```powershell
$env:MAX_ITEMS_PER_SOURCE="8"
$env:NEWS_SOURCES_JSON='[
  {"name":"Bloomberg HT","url":"https://www.bloomberght.com/rss","category":"ekonomi"},
  {"name":"AA Ekonomi","url":"https://www.aa.com.tr/tr/rss/default?cat=ekonomi","category":"ekonomi"},
  {"name":"TechCrunch","url":"https://techcrunch.com/feed/","category":"teknoloji"}
]'
```

## 2) Kurulum

```powershell
pip install -r scripts/requirements-news-scraper.txt
```

## 3) Çalıştırma

Önce test:

```powershell
python scripts/news_scraper.py --dry-run
```

Gerçek insert:

```powershell
python scripts/news_scraper.py --limit 30
```

## Notlar

- Bot normalde `status='pending'` ile yazar.
- Eğer veritabanında henüz `pending` izinli değilse otomatik `draft` fallback yapar.
- `pending` durumunu kalıcı açmak için `supabase/migrations/012_allow_pending_news_drafts.sql` migrationını uygula.
