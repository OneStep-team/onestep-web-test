# 한걸음 · OneStep Web Test

아이가 3D 마을에서 친구와 대화하고 영상편지로 감정을 표현하면 보호자가 연습 기록을 확인하는 Vue 3 앱입니다. 이 저장소에서는 기능을 먼저 구현하고 검증합니다.

**[기능별 완료 체크와 다음 작업](TODO.md)** · [요구사항 v0.8 검토 메모](docs/requirements-v0.8.md)

## 처음 실행하기

Git과 Node.js 22.14 환경을 기준으로 안내합니다. VS Code에서 터미널을 열고 실행하세요.

```sh
git clone https://github.com/OneStep-team/onestep-web-test.git
cd onestep-web-test
npm ci
npm run dev
```

[localhost:5173](http://localhost:5173/)을 Chrome에서 엽니다. PowerShell이 npm 실행을 차단하면 명령의 npm을 npm.cmd로 바꾸세요. 포트 5173이 사용 중이면 기존 서버부터 확인하세요.

### 서버 없이 체험하기

로그인 화면에서 **체험 계정으로 둘러보기**를 누르세요. 개발 모드에서만 보입니다. 체험 데이터는 새로고침하면 초기화됩니다. 실제 개인정보를 입력하지 마세요.

1. **아이** · 마을에서 놀기 → 놀이터 · 민수 → 주제 선택 → 세 번 대화 → 영상편지 보내기 → 예시 결과 보기 → 마을로 돌아가기
2. **보호자** · 보호자 공간 → 체험 PIN `1234` → 주간 기록과 리포트 상세 → 연습 주제 추가·삭제 → 내 정보
3. **마을 조작** · WASD 또는 조이스틱으로 이동합니다. M으로 전경을 전환하고 R로 시점을 초기화합니다.

체험 모드에서는 카메라·마이크를 열지 않습니다. 실제 회원가입, 계정 변경, 녹음 제출과 리포트 생성은 서버 연동이 필요합니다.

## 실제 API에 연결하기

[onestep-server](https://github.com/OneStep-team/onestep-server)의 Spring 서버를 실행하고 일반 로그인 또는 회원가입을 이용하세요. 기본 주소는 `http://localhost:8080/api`입니다. 변경할 때만 .env.example을 .env.local로 복사하고 VITE_API_BASE_URL에 /api까지 포함해 지정한 뒤 개발 서버를 재시작합니다. VITE 변수는 브라우저에 공개되므로 비밀키를 넣지 마세요.

- Spring에서 프론트 출처를 CORS에 허용하세요. AI 판정은 Spring을 거칩니다.
- [onestep-ai](https://github.com/OneStep-team/onestep-ai)에서 가져온 MediaPipe 모듈은 브라우저에서 실행합니다. WASM은 실행·빌드 전에 복사하고 얼굴 모델은 외부에서 내려받습니다. 카메라 사용에는 localhost 또는 HTTPS와 권한이 필요합니다.
- 영상편지 요청은 JSON 측정값과 WebM 음성으로 구성합니다. 무응답에는 음성을 제외합니다. 실제 기기에서 전송 내용을 확인하는 절차는 [TODO](TODO.md)에 있습니다.

## 코드 찾기

| 위치 | 역할 |
| --- | --- |
| src/main.ts · src/router.ts | Vue SPA 시작, 화면 지연 로딩, 로그인·PIN·대화 진입 조건 |
| src/stores | Pinia 로그인, 프로필, 아이 선택, 마을·대화 상태, 알림 |
| src/api.ts · src/domain.ts · src/demo.ts | Axios REST 요청, 역할별 토큰, 응답 타입, 개발용 예시 데이터 |
| src/pages · src/components | 가입, 마을, 대화, 영상편지, 보호자 화면과 공통 입력·모달 |
| src/Service.vue · src/game · assets/blender_lab/han_glb | [3D 마을](https://github.com/OneStep-team/onestep-3d-test) 서비스 코드와 압축 GLB 43개 |
| mediapipe-client · src/letter.mjs | 얼굴·시선·음성 감지와 제출 데이터 구성 |

MEMBER 토큰과 선택한 아이 ID는 탭 세션에 보관합니다. GUARDIAN 토큰은 메모리에만 두며 보호자 영역을 나가면 지웁니다. 대화 중 새로고침하면 마을에서 다시 시작합니다.

## 변경 후 확인

| 명령 | 확인 범위 |
| --- | --- |
| `npm test` | 인증과 API 응답, 영상편지 전송 형식, MediaPipe 모듈 |
| `npm run test:demo` | 개발 서버 실행 중 별도 터미널에서 설치된 Chrome으로 체험 경로 검사 |
| `npm run build` | TypeScript 검사, Vite 빌드, 단일 HTML과 압축 GLB 43개 원본 대조 |
| `npm run preview` | 빌드 결과 확인. 체험 버튼이 없으므로 일반 로그인에는 서버 필요 |

배포 시 정적 서버에서 SPA 경로를 index.html로 연결하세요. 기능을 마칠 때마다 [TODO.md](TODO.md)의 해당 항목에 체크하고 확인 방법과 남은 예외를 함께 업데이트합니다.

## STEP 13 로컬 통합 테스트

Chrome, 프론트 5173, Spring 8080, AI 8081과 테스트용 DB가 필요합니다. AI의 /api/ai/health가 UP이고 apiKeyConfigured가 false인 환경에서만 실행합니다. 실제 운영 계정과 아동 정보는 사용하지 마세요. 각 대화 테스트는 로컬 DB에 세션과 리포트를 남깁니다.

개발 서버와 별도 터미널에서 테스트 전용 STEP_EMAIL, STEP_PASSWORD, STEP_PIN 환경 변수를 지정하세요. PIN은 앞자리 0을 유지하도록 네 자리 문자열로 설정합니다. 값은 저장소에 기록하지 않습니다.

| 실행 명령 | 동작 |
| --- | --- |
| `npm run test:local -- signup` | 신규 계정 전용. 가상 프로필 가입과 로그인, 보호자 PIN 확인 |
| `npm run test:local -- full` | 기존 계정으로 놀이터에서 대화 후 가상 카메라와 합성음으로 NO_FACE 세 번, 새 리포트 확인 |
| `npm run test:local -- silence` | 빵집에서 무음 입력으로 NO_RESPONSE 세 번, 음성 파일 제외와 새 리포트 확인 |
| `npm run test:local -- smile` | 빵집 HAPPY 주제에서 테스트 브라우저의 얼굴 검출 결과만 합성 웃음으로 대체해 성공 경로 확인 |
| `npm run test:local -- reports` | 기존 완료 리포트 상세 조회 |

가입한 계정은 다음 실행부터 signup을 건너뜁니다. Chrome 가상 장치를 이용하고 앱 소리는 테스트 중 끕니다. 표정 분류 이후의 처리와 로컬 API 요청·응답은 실제 코드를 사용합니다. AI 키가 없을 때의 대체 동작이므로 실시간 표정 정확도, 음성 인식 품질, 외부 모델의 답변과 피드백 음성은 별도로 확인해야 합니다.

## 마을과 보호자 화면 확인하기

마을에서 친구 이름을 누르거나 가까이에서 E 키를 누르면 주제를 고를 수 있습니다. 마을로 나가려면 대화 화면의 뒤로 가기 버튼에서 한 번 더 확인하세요. 보호자 공간에서는 주간 기록과 안전 알림, 리포트 검색, 연습 주제와 내 정보를 확인할 수 있습니다.

로컬 전용 테스트 계정과 위 환경 변수를 설정한 뒤 `npm run test:local -- guardian`으로 보호자 기능을 확인할 수 있습니다. 이 검사는 테스트 주제 한 건을 추가하고 수정한 뒤 새로고침과 PIN 재인증을 거쳐 해당 주제만 삭제합니다. 비밀번호나 PIN은 바꾸지 않습니다. 체험 모드 검사는 `npm run test:demo`를 사용하세요.
