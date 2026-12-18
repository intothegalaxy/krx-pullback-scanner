# KRX 눌림목 스캐너 (KOSPI · KOSDAQ)

코스피·코스닥 전 종목(약 2,650개)의 1년 일봉 데이터를 수집해 **52주 고점 대비 낙폭, 바닥 지지선, 이동평균선(MA20·60·120), RSI(14), 최신 네이버 증권 뉴스**를 한눈에 스크리닝하는 정적 웹사이트입니다.

## 주요 기능

- **전 종목 자동 스캔 (`scripts/scan_krx.py`)**
  - 외부 라이브러리 설치 없이 Python 3 표준 라이브러리만으로 동작
  - 코스피·코스닥 전 종목 시세, 250일(약 1년) 일봉 OHLCV, 자동 지지구간(다중 저점/하단 매물대/52주 최저가), RSI(14), 이동평균선 계산
  - 상위 250개 눌림목 후보의 최신 네이버 증권 뉴스 헤드라인·요약 자동 수집
- **웹 대시보드 (`index.html`, `styles.css`, `app.js`)**
  - 원클릭 프리셋: 추천 눌림목 / 바닥 지지선 근접 / 초기 반등(에이비엘형) / 지지대 눌림(스피어형) / RSI 단기 과매도
  - 실시간 슬라이더 필터: 52주 고점 대비 하락률, 저점 대비 반등 상한, 20일 평균 거래대금, 시가총액, RSI(14), 스팩·거래정지·우선주 제외
  - 종목 클릭 시 TradingView Lightweight Charts 기반 **1년 캔들 차트 + 거래량 + MA20/60/120 + 자동 지지선 오버레이**
  - 네이버 증권 / 뉴스·공시 / DART 전자공시 / 트레이딩뷰 바로가기 & 필터 결과 CSV 저장

## 로컬 실행 방법

1. **최신 데이터 수집 (약 40초 소요)**
   ```bash
   python3 scripts/scan_krx.py
   ```
2. **로컬 정적 서버 실행**
   ```bash
   python3 -m http.server 8000
   ```
3. 브라우저에서 `http://localhost:8000` 접속

## 무료 배포 방법 (GitHub Pages / Vercel)

### GitHub Pages (매일 장 마감 후 자동 갱신 포함)
1. 이 폴더를 새 GitHub 저장소에 push 합니다.
2. 저장소 **Settings → Pages → Build and deployment**에서 **Source: Deploy from a branch**, **Branch: `main` / `/ (root)`**를 선택합니다.
3. `.github/workflows/update-data.yml`이 평일 오후 4시 15분(KST)마다 자동으로 전 종목 데이터를 갱신해 커밋합니다. (Actions 탭에서 수동 실행도 가능)

### Vercel
1. GitHub 저장소를 Vercel에 연결합니다.
2. 별도 빌드 명령 없이(`Framework Preset: Other`, `Output Directory: .`) 바로 배포됩니다.

## 주의사항

본 프로젝트는 공개된 시세·일봉 데이터를 기반으로 기술적 지표를 시각화하는 참고용 도구이며 투자 권유가 아닙니다. 실제 매매 전 HTS/MTS와 DART 전자공시에서 실시간 시세 및 공시를 반드시 확인하세요.
