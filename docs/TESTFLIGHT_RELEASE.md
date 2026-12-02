# Релиз в TestFlight (как у Siblingua и One Day in Kyiv)

Самодостаточная инструкция для агента Cursor. Проза на русском, команды — как есть. Источники: рабочие GitHub Actions в репозиториях Siblingua и «Один день в Киеве».

- Siblingua (Intercom): https://github.com/mikerudine/intercom/blob/main/.github/workflows/ios-testflight.yml и https://github.com/mikerudine/intercom/blob/main/ios/README.md
- One Day in Kyiv (KievNight, репозиторий `kyiv-slots`): https://github.com/mikerudine/kyiv-slots/blob/main/.github/workflows/ios-testflight.yml и https://github.com/mikerudine/kyiv-slots/blob/main/ios/README.md

Отдельного репозитория `siblingua` нет: магазинное имя **Siblingua**, Xcode-проект/схема/таргет остаются **Intercomprehension**, bundle id `com.mikerudine.intercomprehension`.

## Жёсткие правила

1. **Не мержить PR.** Готовишь ветку и PR, мержит только Миша.
2. **Не запускай workflow и не используй секреты**, пока Миша в этом же чате явно не скажет «запускай» / «кати в TestFlight» / равнозначное прямое согласие. Косвенное «давай разберёмся» или «научи агента» — ещё не разрешение на запуск.
3. **Не отправляй сборку на App Store Review** (релиз в магазин) без отдельной явной просьбы. Workflow только загружает IPA в App Store Connect / TestFlight и **не** сабмитит ревью, **не** рассылает внешних тестеров.
4. **Никогда не вставляй и не печатай значения секретов:** содержимое `.p8`, Key ID, Issuer ID, Team ID, Expo token и любые другие ключи. В чате, в логах, в PR и в файлах репозитория — только **имена** секретов и плейсхолдеры `${{ secrets.NAME }}`.
5. API-ключ пишется только во временный файл на GitHub-раннере (`$RUNNER_TEMP`), не в workspace и не в артефакты. Локально ключ не копируй, не читай и не используй для `altool` / `xcodebuild`.
6. Не открывай закрытый стенд Intercom (basic auth и noindex не трогать).

## Как это устроено

Сборка идёт **не на Mac Миши**, а в GitHub Actions на раннере `macos-latest`. Workflow автоматически подписывает архив ключом App Store Connect API (automatic signing), делает `xcodebuild archive`, экспортирует IPA по `ExportOptions.plist` и загружает его через `xcrun altool --upload-package`.

Номер сборки (`CFBundleVersion` / `CURRENT_PROJECT_VERSION`) выставляется в момент архива: workflow спрашивает у App Store Connect API последний билд этой marketing-версии и берёт `+1`. Если запрос не удался — запасной номер `github.run_number * 10 + github.run_attempt`. Коммитить bump в git не нужно.

Это **не** Expo EAS. У PointsToGo другой путь (EAS Submit). Этот плейбук — для нативных Xcode-оболочек (Siblingua, One Day in Kyiv) и для **Capacitor** (Jam Match). Не смешивай шаги EAS с этим workflow.

### Jam Match (Capacitor + CocoaPods)

Репозиторий: [mikerudine/jam-match](https://github.com/mikerudine/jam-match). Workflow: `.github/workflows/ios-testflight.yml`.

| | Jam Match |
|---|---|
| Оболочка | Capacitor 9 + CocoaPods |
| Перед архивом | `npm ci` → `npm run build` (bake `VITE_*`) → `npx cap sync ios` |
| Xcode | `ios/App/App.xcworkspace` / scheme `App` (**не** `.xcodeproj`) |
| Bundle ID | `com.jammatch.app` (карточка в ASC уже есть) |
| ASC App ID | `6841964245` |
| Marketing version | `1.0.0` |
| Триггер | только `workflow_dispatch` |
| Доп. секреты | те же `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_TELEGRAM_BOT_USERNAME`, что и для Pages |

Без `cap sync` в IPA попадёт пустой/старый `App/public`, а без workspace CocoaPods-таргеты не соберутся.

Локальный Archive в Xcode на Mac Миши возможен только если он сам явно разрешит checkout/archive. Предпочтительный путь, который он просил для этих приложений, — GitHub Actions.

## Исходные приложения (для сверки)

| | Siblingua | One Day in Kyiv | Jam Match |
|---|---|---|---|
| Репозиторий | [mikerudine/intercom](https://github.com/mikerudine/intercom) | [mikerudine/kyiv-slots](https://github.com/mikerudine/kyiv-slots) | [mikerudine/jam-match](https://github.com/mikerudine/jam-match) |
| Workflow | `.github/workflows/ios-testflight.yml` | то же имя | то же имя |
| Триггер | **только** `workflow_dispatch` | `workflow_dispatch` **или** `push` в `main` по путям `ios/**` и сам workflow | **только** `workflow_dispatch` |
| Display name | Siblingua | One Day in Kyiv | Jam Match |
| Xcode project / scheme | `ios/Intercomprehension.xcodeproj` / `Intercomprehension` | `ios/OneDayInKyiv.xcodeproj` / `OneDayInKyiv` | `ios/App/App.xcworkspace` / `App` |
| Bundle ID | `com.mikerudine.intercomprehension` | `com.mikerudine.onedayinkyiv` | `com.jammatch.app` |
| ASC App ID (Apple ID приложения) | `6833666452` | `6833437365` | `6841964245` |
| Marketing version (сейчас) | `1.0.0` | `1.0.0` | `1.0.0` |
| Дополнительно | Перед релизом пересобрать и закоммитить bundled `OfflineSite` (`./scripts/ios/build-offline-pack.sh`) | Контент игр живёт на GitHub Pages; новый нативный билд нужен, только когда меняется оболочка (иконка, имя, permissions, нативный код) | Capacitor: перед архивом `npm ci && npm run build && npx cap sync ios`; нужны `VITE_*` секреты |

Для новых приложений по умолчанию копируй модель Siblingua: **только `workflow_dispatch`**, без автозапуска на push. Автозапуск на `main` у KievNight удобен, но случайно отправит сборку при любом изменении в `ios/`.

## Предварительные условия

В Apple Developer / App Store Connect уже должны быть:

- Bundle ID приложения.
- Запись приложения (App Store Connect numeric Apple ID — это `ASC_APP_ID` в workflow, не секрет).
- Ключ App Store Connect API с правом на загрузку сборок. Сам ключ в репозиторий не кладут.

В GitHub репозитория (Settings → Secrets and variables → Actions) — **ровно эти четыре имени**. Значения Миша вставляет в UI GitHub сам; агент их не копирует и не просит вставить в чат:

| Имя секрета | Что это (описание, не значение) |
|---|---|
| `APP_STORE_CONNECT_KEY_ID` | Key ID ключа API |
| `APP_STORE_CONNECT_ISSUER_ID` | Issuer ID |
| `APP_STORE_CONNECT_API_KEY` | Полный текст `.p8` PEM, включая строки `BEGIN` / `END PRIVATE KEY`. Многострочный секрет, **не** base64 |
| `APP_STORE_CONNECT_TEAM_ID` | Apple Team ID |

Сертификаты и provisioning profiles в репозиторий не кладутся: подпись automatic, ключ API обновляет профили на раннере (`-allowProvisioningUpdates`).

В `Info.plist` / проекте:

- `CFBundleShortVersionString` = `$(MARKETING_VERSION)`, `CFBundleVersion` = `$(CURRENT_PROJECT_VERSION)`.
- `ITSAppUsesNonExemptEncryption` = `false`, если приложение использует только обычный HTTPS и не содержит неосвобождённого шифрования. Это снимает вопрос export compliance при обработке билда. Если появится своё шифрование — ключ и ответ меняет только Миша.
- Usage description (`NSMicrophoneUsageDescription`, камера, геолокация, трекинг и т.д.) — **только для API, которые приложение реально вызывает**. Нет API — ключ не добавляй. Есть API без текста — Apple отвергнет билд (так уже было с микрофоном у другого приложения).

Для Siblingua отдельно: в бандле должен быть актуальный offline pack (`ios/Intercomprehension/OfflineSite/index.html`, `offline-pack/snapshot.json`, `cache-manifest.json`, `.bundle-built-at`). Workflow это проверяет и ещё раз смотрит, что pack попал в `.app` внутри IPA.

## Как добавить workflow в новый репозиторий

1. Скопируй шаблон ниже в `.github/workflows/ios-testflight.yml`.
2. Подставь свои `PROJECT_PATH`, `SCHEME`, `BUNDLE_ID`, `ASC_APP_ID`, `MARKETING_VERSION` и имя архива. Не копируй чужой `ASC_APP_ID`.
3. При необходимости добавь свои pre-check шаги (как offline pack у Siblingua) **до** archive.
4. Открой PR. **Не мержи.** Попроси Мишу: (а) вмержить PR, (б) завести в репозитории четыре секрета с именами выше, (в) явно разрешить первый `workflow_dispatch`.
5. Запускай workflow только после этого явного разрешения.

### Шаблон `.github/workflows/ios-testflight.yml`

Имена секретов должны совпасть один в один. Значения секретов в файл не пишутся — только `${{ secrets.NAME }}`.

```yaml
# Archive the native iOS shell and upload the IPA to TestFlight.
# Requires repository secrets (names must match exactly):
#   APP_STORE_CONNECT_KEY_ID
#   APP_STORE_CONNECT_ISSUER_ID
#   APP_STORE_CONNECT_API_KEY
#   APP_STORE_CONNECT_TEAM_ID
#
# Default trigger is workflow_dispatch only. Do not add pull_request.
# Do not run this workflow until the owner explicitly asks for TestFlight.
# Never submit for App Store Review from this workflow.
# Never print secret values. The .p8 key is written only under $RUNNER_TEMP.

name: iOS TestFlight

"on":
  workflow_dispatch:
  # One Day in Kyiv also has:
  # push:
  #   branches: [main]
  #   paths:
  #     - "ios/**"
  #     - ".github/workflows/ios-testflight.yml"
  # Prefer dispatch-only for new apps.

concurrency:
  group: ios-testflight
  cancel-in-progress: false

permissions:
  contents: read

jobs:
  testflight:
    name: Archive & upload to TestFlight
    runs-on: macos-latest
    timeout-minutes: 60

    env:
      PROJECT_PATH: ios/YourApp.xcodeproj
      SCHEME: YourApp
      BUNDLE_ID: com.mikerudine.yourapp
      ASC_APP_ID: "0000000000"
      MARKETING_VERSION: "1.0.0"

    steps:
      - name: Checkout
        uses: actions/checkout@v4

      - name: Require App Store Connect app id
        run: |
          set -euo pipefail
          if [ -z "${ASC_APP_ID}" ] || [ "${ASC_APP_ID}" = "0000000000" ]; then
            echo "::error::Set ASC_APP_ID in this workflow to the App Store Connect numeric Apple ID, then re-run workflow_dispatch."
            exit 1
          fi
          echo "ASC_APP_ID is set."

      - name: Select latest stable Xcode
        uses: maxim-lobanov/setup-xcode@v1
        with:
          xcode-version: latest-stable

      - name: Show Xcode version
        run: xcodebuild -version

      - name: Require App Store Connect secrets
        env:
          APP_STORE_CONNECT_KEY_ID: ${{ secrets.APP_STORE_CONNECT_KEY_ID }}
          APP_STORE_CONNECT_ISSUER_ID: ${{ secrets.APP_STORE_CONNECT_ISSUER_ID }}
          APP_STORE_CONNECT_API_KEY: ${{ secrets.APP_STORE_CONNECT_API_KEY }}
          APP_STORE_CONNECT_TEAM_ID: ${{ secrets.APP_STORE_CONNECT_TEAM_ID }}
        run: |
          set -euo pipefail
          missing=0
          for name in \
            APP_STORE_CONNECT_KEY_ID \
            APP_STORE_CONNECT_ISSUER_ID \
            APP_STORE_CONNECT_API_KEY \
            APP_STORE_CONNECT_TEAM_ID
          do
            if [ -z "${!name}" ]; then
              echo "::error::Missing required GitHub Actions secret: ${name}"
              missing=1
            fi
          done
          if [ "${missing}" -ne 0 ]; then
            echo "::error::Add all four App Store Connect secrets, then re-run this workflow."
            exit 1
          fi
          echo "All required App Store Connect secrets are present."

      - name: Write API key to runner temp
        id: api_key
        env:
          APP_STORE_CONNECT_KEY_ID: ${{ secrets.APP_STORE_CONNECT_KEY_ID }}
          APP_STORE_CONNECT_API_KEY: ${{ secrets.APP_STORE_CONNECT_API_KEY }}
        run: |
          set -euo pipefail
          # Keep the .p8 outside the workspace so it cannot land in build artifacts.
          KEY_PATH="${RUNNER_TEMP}/AuthKey_${APP_STORE_CONNECT_KEY_ID}.p8"
          # Do not echo or set -x around the key material.
          printf '%s\n' "${APP_STORE_CONNECT_API_KEY}" > "${KEY_PATH}"
          chmod 600 "${KEY_PATH}"
          # altool discovers AuthKey_<id>.p8 under these private_keys directories.
          mkdir -p "${RUNNER_TEMP}/private_keys" "${HOME}/.appstoreconnect/private_keys"
          cp "${KEY_PATH}" "${RUNNER_TEMP}/private_keys/AuthKey_${APP_STORE_CONNECT_KEY_ID}.p8"
          cp "${KEY_PATH}" "${HOME}/.appstoreconnect/private_keys/AuthKey_${APP_STORE_CONNECT_KEY_ID}.p8"
          chmod 600 \
            "${RUNNER_TEMP}/private_keys/AuthKey_${APP_STORE_CONNECT_KEY_ID}.p8" \
            "${HOME}/.appstoreconnect/private_keys/AuthKey_${APP_STORE_CONNECT_KEY_ID}.p8"
          echo "key_path=${KEY_PATH}" >> "${GITHUB_OUTPUT}"
          echo "API key file written under RUNNER_TEMP (path omitted from logs)."

      - name: Resolve next build number
        id: build_number
        env:
          APP_STORE_CONNECT_KEY_ID: ${{ secrets.APP_STORE_CONNECT_KEY_ID }}
          APP_STORE_CONNECT_ISSUER_ID: ${{ secrets.APP_STORE_CONNECT_ISSUER_ID }}
          KEY_PATH: ${{ steps.api_key.outputs.key_path }}
          FALLBACK_BUILD: ${{ github.run_number }}
          FALLBACK_ATTEMPT: ${{ github.run_attempt }}
        run: |
          set -euo pipefail
          FALLBACK_BUILD_NUMBER=$(( FALLBACK_BUILD * 10 + FALLBACK_ATTEMPT ))
          BUILD_NUMBER="${FALLBACK_BUILD_NUMBER}"
          VENV_DIR="${RUNNER_TEMP}/asc-venv"
          SCRIPT_PATH="${RUNNER_TEMP}/next_build_number.py"
          RESOLVED_PATH="${RUNNER_TEMP}/resolved_build_number.txt"

          cat > "${SCRIPT_PATH}" <<'PY'
          import json
          import os
          import sys
          import time
          import urllib.error
          import urllib.parse
          import urllib.request

          import jwt

          key_id = os.environ["APP_STORE_CONNECT_KEY_ID"]
          issuer_id = os.environ["APP_STORE_CONNECT_ISSUER_ID"]
          key_path = os.environ["KEY_PATH"]
          app_id = os.environ["ASC_APP_ID"]
          marketing = os.environ["MARKETING_VERSION"]
          fallback = int(os.environ["FALLBACK_BUILD"]) * 10 + int(os.environ["FALLBACK_ATTEMPT"])

          with open(key_path, "r", encoding="utf-8") as handle:
              private_key = handle.read()

          now = int(time.time())
          token = jwt.encode(
              {
                  "iss": issuer_id,
                  "iat": now,
                  "exp": now + 20 * 60,
                  "aud": "appstoreconnect-v1",
              },
              private_key,
              algorithm="ES256",
              headers={"alg": "ES256", "kid": key_id, "typ": "JWT"},
          )
          if isinstance(token, bytes):
              token = token.decode("ascii")


          def fetch(url: str):
              request = urllib.request.Request(
                  url,
                  headers={
                      "Authorization": f"Bearer {token}",
                      "Accept": "application/json",
                  },
              )
              with urllib.request.urlopen(request, timeout=60) as response:
                  return json.load(response)


          latest = None
          query = urllib.parse.urlencode(
              {
                  "filter[app]": app_id,
                  "filter[preReleaseVersion.version]": marketing,
                  "sort": "-version",
                  "limit": "1",
                  "fields[builds]": "version",
              }
          )
          try:
              payload = fetch(f"https://api.appstoreconnect.apple.com/v1/builds?{query}")
              data = payload.get("data") or []
              if data:
                  latest = data[0]["attributes"]["version"]
          except urllib.error.HTTPError as exc:
              sys.stderr.write(
                  f"Filtered build lookup returned HTTP {exc.code}; trying unfiltered latest.\n"
              )
              query = urllib.parse.urlencode(
                  {
                      "filter[app]": app_id,
                      "sort": "-uploadedDate",
                      "limit": "1",
                      "fields[builds]": "version",
                  }
              )
              try:
                  payload = fetch(f"https://api.appstoreconnect.apple.com/v1/builds?{query}")
                  data = payload.get("data") or []
                  if data:
                      latest = data[0]["attributes"]["version"]
              except urllib.error.HTTPError as exc2:
                  sys.stderr.write(
                      f"Unfiltered build lookup returned HTTP {exc2.code}; using fallback.\n"
                  )
                  latest = None
          except Exception as exc:  # noqa: BLE001 — always emit a build number
              sys.stderr.write(f"Build lookup failed ({exc!r}); using fallback.\n")
              latest = None

          if latest is None:
              print(fallback)
              sys.stderr.write(
                  f"No TestFlight builds found; using fallback build number {fallback}.\n"
              )
          else:
              try:
                  nxt = int(str(latest).strip()) + 1
              except ValueError:
                  nxt = fallback
                  sys.stderr.write(
                      f"Latest build version {latest!r} is non-numeric; using fallback {fallback}.\n"
                  )
              print(nxt)
              sys.stderr.write(
                  f"Next build number: {nxt} (previous TestFlight build {latest}).\n"
              )
          PY

          # venv/pip/API lookup failures must not fail the job — fall back instead.
          set +e
          (
            set -euo pipefail
            python3 -m venv "${VENV_DIR}"
            # Install into the venv only (avoids PEP 668 externally-managed-environment).
            "${VENV_DIR}/bin/python" -m pip install --quiet "PyJWT[crypto]"
            "${VENV_DIR}/bin/python" "${SCRIPT_PATH}" > "${RESOLVED_PATH}"
          )
          lookup_status=$?
          set -euo pipefail

          if [ "${lookup_status}" -eq 0 ] && [ -s "${RESOLVED_PATH}" ]; then
            BUILD_NUMBER="$(tr -d '[:space:]' < "${RESOLVED_PATH}")"
            if [ -z "${BUILD_NUMBER}" ]; then
              BUILD_NUMBER="${FALLBACK_BUILD_NUMBER}"
              echo "::warning::Empty ASC build number; using fallback ${FALLBACK_BUILD_NUMBER}."
            fi
          else
            BUILD_NUMBER="${FALLBACK_BUILD_NUMBER}"
            echo "::warning::App Store Connect build lookup failed (exit ${lookup_status}); using fallback ${FALLBACK_BUILD_NUMBER}."
          fi

          echo "build_number=${BUILD_NUMBER}" >> "${GITHUB_OUTPUT}"
          echo "Using CFBundleVersion / CURRENT_PROJECT_VERSION=${BUILD_NUMBER}"

      - name: Write ExportOptions.plist
        env:
          APP_STORE_CONNECT_TEAM_ID: ${{ secrets.APP_STORE_CONNECT_TEAM_ID }}
        run: |
          set -euo pipefail
          EXPORT_OPTIONS="${RUNNER_TEMP}/ExportOptions.plist"
          # TEAM_ID is substituted by the shell; do not print the file.
          cat > "${EXPORT_OPTIONS}" <<EOF
          <?xml version="1.0" encoding="UTF-8"?>
          <!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
          <plist version="1.0">
          <dict>
          	<key>method</key>
          	<string>app-store-connect</string>
          	<key>destination</key>
          	<string>export</string>
          	<key>teamID</key>
          	<string>${APP_STORE_CONNECT_TEAM_ID}</string>
          	<key>signingStyle</key>
          	<string>automatic</string>
          	<key>uploadSymbols</key>
          	<true/>
          	<key>manageAppVersionAndBuildNumber</key>
          	<false/>
          </dict>
          </plist>
          EOF
          echo "EXPORT_OPTIONS=${EXPORT_OPTIONS}" >> "${GITHUB_ENV}"
          echo "Wrote ExportOptions.plist under RUNNER_TEMP"

      - name: Archive Release build
        env:
          APP_STORE_CONNECT_KEY_ID: ${{ secrets.APP_STORE_CONNECT_KEY_ID }}
          APP_STORE_CONNECT_ISSUER_ID: ${{ secrets.APP_STORE_CONNECT_ISSUER_ID }}
          APP_STORE_CONNECT_TEAM_ID: ${{ secrets.APP_STORE_CONNECT_TEAM_ID }}
          KEY_PATH: ${{ steps.api_key.outputs.key_path }}
          BUILD_NUMBER: ${{ steps.build_number.outputs.build_number }}
        run: |
          set -euo pipefail
          ARCHIVE_PATH="${RUNNER_TEMP}/${SCHEME}.xcarchive"
          echo "ARCHIVE_PATH=${ARCHIVE_PATH}" >> "${GITHUB_ENV}"
          xcodebuild \
            -project "${PROJECT_PATH}" \
            -scheme "${SCHEME}" \
            -configuration Release \
            -destination "generic/platform=iOS" \
            -archivePath "${ARCHIVE_PATH}" \
            -allowProvisioningUpdates \
            -authenticationKeyPath "${KEY_PATH}" \
            -authenticationKeyID "${APP_STORE_CONNECT_KEY_ID}" \
            -authenticationKeyIssuerID "${APP_STORE_CONNECT_ISSUER_ID}" \
            CODE_SIGN_STYLE=Automatic \
            DEVELOPMENT_TEAM="${APP_STORE_CONNECT_TEAM_ID}" \
            CURRENT_PROJECT_VERSION="${BUILD_NUMBER}" \
            MARKETING_VERSION="${MARKETING_VERSION}" \
            archive

      - name: Export App Store IPA
        env:
          APP_STORE_CONNECT_KEY_ID: ${{ secrets.APP_STORE_CONNECT_KEY_ID }}
          APP_STORE_CONNECT_ISSUER_ID: ${{ secrets.APP_STORE_CONNECT_ISSUER_ID }}
          KEY_PATH: ${{ steps.api_key.outputs.key_path }}
        run: |
          set -euo pipefail
          EXPORT_PATH="${RUNNER_TEMP}/ipa-export"
          mkdir -p "${EXPORT_PATH}"
          xcodebuild \
            -exportArchive \
            -archivePath "${ARCHIVE_PATH}" \
            -exportPath "${EXPORT_PATH}" \
            -exportOptionsPlist "${EXPORT_OPTIONS}" \
            -allowProvisioningUpdates \
            -authenticationKeyPath "${KEY_PATH}" \
            -authenticationKeyID "${APP_STORE_CONNECT_KEY_ID}" \
            -authenticationKeyIssuerID "${APP_STORE_CONNECT_ISSUER_ID}"
          IPA_PATH="$(find "${EXPORT_PATH}" -name '*.ipa' -type f -print -quit)"
          if [ -z "${IPA_PATH}" ]; then
            echo "::error::Export succeeded but no IPA was produced under runner temp export dir"
            exit 1
          fi
          echo "IPA_PATH=${IPA_PATH}" >> "${GITHUB_ENV}"
          echo "Exported IPA under RUNNER_TEMP."

      - name: Upload IPA to TestFlight
        env:
          APP_STORE_CONNECT_KEY_ID: ${{ secrets.APP_STORE_CONNECT_KEY_ID }}
          APP_STORE_CONNECT_ISSUER_ID: ${{ secrets.APP_STORE_CONNECT_ISSUER_ID }}
          BUILD_NUMBER: ${{ steps.build_number.outputs.build_number }}
        run: |
          set -euo pipefail
          # Upload only — does not submit for App Store review and does not
          # notify external testers. Skipping the wait for processing is fine.
          xcrun altool \
            --upload-package "${IPA_PATH}" \
            --type ios \
            --apple-id "${ASC_APP_ID}" \
            --bundle-id "${BUNDLE_ID}" \
            --bundle-version "${BUILD_NUMBER}" \
            --bundle-short-version-string "${MARKETING_VERSION}" \
            --apiKey "${APP_STORE_CONNECT_KEY_ID}" \
            --apiIssuer "${APP_STORE_CONNECT_ISSUER_ID}"
          echo "Upload to App Store Connect / TestFlight finished."

      - name: Scrub API key from runner temp
        if: always()
        env:
          APP_STORE_CONNECT_KEY_ID: ${{ secrets.APP_STORE_CONNECT_KEY_ID }}
          KEY_PATH: ${{ steps.api_key.outputs.key_path }}
        run: |
          set +e
          rm -f \
            "${KEY_PATH}" \
            "${RUNNER_TEMP}/private_keys/AuthKey_${APP_STORE_CONNECT_KEY_ID}.p8" \
            "${HOME}/.appstoreconnect/private_keys/AuthKey_${APP_STORE_CONNECT_KEY_ID}.p8" \
            "${RUNNER_TEMP}/next_build_number.py" \
            "${RUNNER_TEMP}/resolved_build_number.txt"
          rm -rf "${RUNNER_TEMP}/asc-venv"
          echo "API key copies removed from runner temp (if present)."
```

Важные детали, которые уже учтены в шаблоне (на них мы уже обжигались):

- PyJWT ставить в venv под `$RUNNER_TEMP`, не через `pip install --user` (на `macos-latest` будет PEP 668 `externally-managed-environment`).
- Ошибка lookup номера сборки не должна валить job — есть fallback.
- Имена переменных в `GITHUB_ENV` пиши и читай в одном регистре: `ARCHIVE_PATH`, `EXPORT_OPTIONS`, `IPA_PATH`. Раннер чувствителен к регистру; из-за `archive_path` vs `ARCHIVE_PATH` экспорт падал с `unbound variable`.
- IPA искать через `find … -print -quit`, не `find | head` (ломается при `pipefail`).
- Загрузка только `altool --upload-package` (флаг `--upload-app` устарел).
- `ExportOptions.plist` пишется во временный каталог раннера, в репозиторий не коммитится. `manageAppVersionAndBuildNumber` = `false`, чтобы Apple не перетёр номер, который выставил workflow.
- Не печатай `ExportOptions.plist` и путь к `.p8` в логах.

## Чеклист перед запуском

- [ ] Нужные нативные изменения вмержены в ту ветку, с которой будет dispatch (обычно `main`). Агент PR не мержит.
- [ ] `Info.plist`: `ITSAppUsesNonExemptEncryption` и usage descriptions сверены с реальным кодом.
- [ ] Для Siblingua: offline pack пересобран и закоммичен, если менялись web/контент.
- [ ] Для One Day in Kyiv: если менялись только HTML-игры на Pages, нативный релиз не нужен.
- [ ] Для Jam Match: `ASC_APP_ID` в workflow заполнен; в репозитории есть четыре ASC-секрета **и** `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` / `VITE_TELEGRAM_BOT_USERNAME`.
- [ ] В репозитории есть все четыре ASC-секрета (проверяется шагом workflow; не выводи их).
- [ ] Есть явное «запускай» от Миши в этом чате.

## Как запустить и проверить (только после разрешения)

```bash
# Из корня репозитория или с --repo
gh workflow run ios-testflight.yml --repo mikerudine/<repo> --ref main

# Найти прогон и дождаться
gh run list --repo mikerudine/<repo> --workflow ios-testflight.yml --limit 5
gh run watch <run-id> --repo mikerudine/<repo>
```

Успешный job значит: IPA принят на загрузку. Дальше Apple ещё **обрабатывает** билд (часто десятки минут). Пока обработка не закончится, сборки может не быть на вкладке Builds у группы тестировщиков — это нормально, не запускай второй workflow сразу.

Проверка без печати секретов:

```bash
gh run view <run-id> --repo mikerudine/<repo>
# В логах шага Resolve next build number будет «Using CFBundleVersion / CURRENT_PROJECT_VERSION=N»
# В конце Upload — «Upload to App Store Connect / TestFlight finished.»
```

Дальше Миша смотрит App Store Connect → TestFlight: статус обработки, затем Internal / External группу. Агент не ходит в ASC с ключом и не читает `.p8`.

## Группы TestFlight

**Internal.** В группу можно добавить только людей, у которых уже есть доступ в App Store Connect (пользователи команды). После обработки билда они видят его в TestFlight без Beta App Review.

**External.** Для внешних тестеров (публичная ссылка, люди не из Acc) первая сборка версии обычно должна пройти **Beta App Review**. Пока ревью не одобрено, в группе «билда нет», хотя в общем списке Builds он уже есть — так уже было. Одобрение часто занимает несколько часов, иногда до суток. После одобрения тестер получает письмо, публичная ссылка начинает работать. Последующие билды **той же** marketing-версии часто проходят без повторного ревью.

Workflow сам **не** добавляет билд во внешнюю группу и **не** нажимает Submit for Review.

**«Ready to Submit», а кнопки Submit нет.** Если сборку добавили во внешнюю группу без диалога сабмита (так бывает, в том числе если билд приехал со стороны вроде Expo), она зависает в Ready to Submit. Исправление: убрать билд из группы и добавить снова кнопкой «+» — тогда появляется диалог Submit for Review. Делает это Миша в App Store Connect, либо агент подсказывает эти клики, но сам не сабмитит без явной просьбы.

На App Store Review (релиз в магазин) это не похоже и само не отправляется. URL политики конфиденциальности не выдумывай и не публикуй, пока Миша не попросит.

## Типичные ошибки и как чинить

| Симптом | Что делать |
|---|---|
| `Missing required GitHub Actions secret: NAME` | Миша добавляет недостающий секрет в Settings репозитория. Не проси вставить значение в чат. |
| `externally-managed-environment` на шаге номера сборки | Ставь PyJWT в venv, как в шаблоне; не используй `pip install --user`. Job при этом должен уметь уйти в fallback, а не падать. |
| `ARCHIVE_PATH: unbound variable` на экспорте | Имена в `GITHUB_ENV` и в последующих шагах совпадают по регистру (`ARCHIVE_PATH`, не `archive_path`). |
| `altool --upload-app` ругается / deprecated | Только `--upload-package` плюс `--type ios`, `--apple-id`, `--bundle-id`, `--bundle-version`, `--bundle-short-version-string`. |
| Duplicate build / номер не вырос | Смотри, какой номер выставил шаг Resolve; не перезапускай тот же fallback вслепую. Дождись обработки предыдущего аплоада. |
| ITMS rejection: нет `NSMicrophoneUsageDescription` (или другой usage key) | Добавь осмысленный текст в `Info.plist` только если API реально используется; иначе убери вызов API. Новый билд — новый номер. |
| Билд завис на export compliance | В `Info.plist` должен быть `ITSAppUsesNonExemptEncryption` = `false` для обычного HTTPS-приложения. |
| В Builds билд есть, во внешней группе нет | Нужен Beta App Review. Не путать с «workflow не залил». |
| Ready to Submit без кнопки Submit | Убрать билд из внешней группы и добавить заново через «+». |
| Internal-тестер не видит билд | Он должен быть пользователем App Store Connect, не просто email в TestFlight. |
| Siblingua: workflow ругается на отсутствующий OfflineSite | Запусти `./scripts/ios/build-offline-pack.sh`, закоммить результат через PR, после мержа Миши — новый dispatch. |
| Jam Match: archive через `.xcodeproj` / нет Pods | Только `-workspace ios/App/App.xcworkspace`; перед архивом обязателен `npx cap sync ios`. |
| Jam Match: в TestFlight setup-экран SPA | Не запеклись `VITE_*` — проверь секреты и шаг Build SPA. |
| Случайный запуск из-за push в `ios/**` | У новых приложений оставляй только `workflow_dispatch`. У `kyiv-slots` push-триггер уже есть — не расширяй его без спроса. |

## Чего этот workflow не делает

- Не публикует приложение в App Store.
- Не отвечает за EAS / Expo (другой процесс).
- Не рассылает внешних тестеров и не создаёт группы.
- Не повышает `MARKETING_VERSION`. Если нужна новая версия (`1.0.1` и т.д.), меняй константу в workflow (и в проекте, если она зашита) отдельным PR; номер билда внутри версии по-прежнему выставит CI.
