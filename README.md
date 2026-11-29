# Рядом — лендинг

Статический сайт без сборки: `index.html`, `css/style.css`, `js/main.js`, `js/config.js`.

## Публикация на GitHub Pages
1. Залейте все файлы в корень репозитория (ветка `main`), включая папку `.github`.
2. В репозитории: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. После пуша workflow `Deploy to GitHub Pages` опубликует сайт на `https://<user>.github.io/<repo>/`.

## Контакты и форма
Заполните `js/config.js`: e-mail, Telegram, GitHub. Для отправки формы без почтового клиента укажите ссылку Formspree.
