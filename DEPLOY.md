# Развёртывание

## Сервер

```bash
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --host 0.0.0.0 --port 8001
```

Для production — за HTTPS-прокси (nginx/caddy). Приложение раздаёт frontend и API с одного origin.

### Переменные `.env`

| Переменная | Смысл |
|---|---|
| `WEATHER_LAT/LON`, `WEATHER_CACHE_MINUTES` | координаты и TTL кэша погоды |
| `USER_NAME` | имя в приветствии (по умолчанию Александра) |
| `DEFAULT_STYLE` | стиль приветствия по умолчанию |
| `PUBLIC_URL` | внешний HTTPS-адрес приложения |
| `MAX_BOT_TOKEN`, `MAX_WEBHOOK_SECRET`, `BOT_USERNAME` | только для точки запуска приложения |

## Точка запуска

Бот используется только чтобы открыть приложение: по `/start` он отправляет приветствие и кнопку «Открыть карту» со ссылкой на `PUBLIC_URL`. Регистрация вебхука:

```bash
python scripts/register_webhook.py --url https://your-domain.example/api/bot/webhook
```

В интерфейсе приложения бот не упоминается.

## Мини-приложение

В настройках мини-приложения укажите HTTPS-адрес, где раздаётся frontend.

## Статическая версия

```bash
python scripts/export_static.py   # → dist/
```

Загрузите содержимое `dist/` в репозиторий Pages. Отметки и фото в любой версии хранятся только в сессии пользователя.

## История изменений

См. `CHANGELOG.json` в корне проекта.
