## Применить скрипты для сравнения структуры БД и содержимого БД при переходе v1 -> v2

### Описание


0) изучить файлы docker-compose.* Начинаем с чистого окружения.

1) запустить через docker compose контейнеры для образов postgres:16-alpine/atsvetkov2020/warehouse-backend:v1/atsvetkov2020/warehouse-frontend:v1   

2) внести изменения в данные вручную через Фронтенд. Обратиться к пользователю

3) сохранить информацию о БД скриптами "db:structure" "db:data"

4) остановить atsvetkov2020/warehouse-backend:v1/atsvetkov2020/warehouse-frontend:v1

5) поднять новые v2 версии atsvetkov2020/warehouse-backend:v2/atsvetkov2020/warehouse-frontend:v2

6) дождаться, когда запустятся и сохранить информацию о БД скриптами "db:structure" "db:data" в файлы v2

7) сравнить сохраненные данные вручную. Обратиться к пользователю



