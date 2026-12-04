# Quy định làm việc cho SmartOmni FE

Áp dụng cho mọi công việc trong repository này.

## Primary Objectives

- Minimize unnecessary token consumption.
- Maintain code quality and visual consistency.
- Preserve existing architecture and business logic.

## Graph-First Context Retrieval

- Prefer CodeGraph MCP for repository exploration.
- Use CodeGraph to locate components, routes, symbols, dependencies, and affected files.
- Skip graph queries when exact file paths are known.
- Retrieve only the minimum context required.
- Avoid repository-wide scans unless necessary.
- Avoid redundant file reads and repeated queries.
- Fall back to direct source inspection when graph results are incomplete or outdated.

## Frontend Development

- Follow existing React and Vite conventions.
- Reuse existing components and design tokens.
- Read relevant JSX and CSS modules directly.
- Preserve existing business logic and API contracts.
- Preserve routing, authentication, and permissions.
- Avoid unrelated refactoring.
- Avoid unnecessary dependencies.
- Maintain responsive design and accessibility.

## Execution Efficiency

- Make minimal, targeted changes.
- Group related changes into a single execution.
- Avoid unnecessary tool calls.
- Limit command output to relevant information.
- Do not inspect generated files or node_modules.
- Do not create documentation unless requested.

## Validation

- Prefer targeted validation.
- Run full builds when necessary.
- Avoid redundant browser checks and screenshots.
- Investigate failures before retrying.
- Never claim validation succeeded without evidence.

## Communication

- Keep progress updates concise.
- Avoid repeating requirements.
- Report changed files and validation results.
- Highlight unresolved issues.
- Provide detailed explanations only when requested.

## Phạm vi: chỉ frontend

- Chỉ thay đổi code trong SmartOmni_FE. Chỉ thao tác trên repo BE khi người dùng yêu cầu cập nhật BE để kiểm thử FE.
- Mỗi lần pull `develop` của BE theo yêu cầu, bật Docker Desktop nếu cần, chạy `docker compose up -d --build` trong repo BE, rồi kiểm tra gateway local sẵn sàng trước khi kiểm thử FE qua API thật.
- Các thao tác trên BE trong quy trình này giới hạn ở pull, đọc hợp đồng API, build và chạy Compose local. Không sửa code BE, cấu hình hạ tầng, seed tài khoản, chạy SQL, sửa database trực tiếp hoặc triển khai BE.
- Nối và kiểm thử FE bằng API hiện có, dựa trên tài liệu/hợp đồng API trong repo FE hoặc do người dùng cung cấp. Không tự sửa BE để đáp ứng FE.
- Khi thiếu API hoặc BE trả lỗi, báo rõ giới hạn và phần cần phía BE xử lý; không vượt phạm vi frontend.

## Quy trình Git bắt buộc

1. Tạo nhánh phụ có tiền tố `feature/` cho mỗi công việc, mặc định từ `develop` đã cập nhật.
2. Thực hiện thay đổi, kiểm tra phù hợp, commit và push nhánh feature.
3. Merge feature vào `develop` và push `develop` để người dùng kiểm tra.
4. Chờ người dùng kiểm tra và **đồng ý rõ ràng cho lần merge cụ thể** mới được merge vào `main`.

- Không commit/push trực tiếp lên `main`.
- Không tự merge `develop` hoặc feature vào `main`, không tự deploy production hay bật auto-merge vào `main`.
- Việc người dùng yêu cầu làm tính năng, sửa lỗi, push hoặc merge vào `develop` không phải là đồng ý merge vào `main`.
- Không thay đổi các quy định này để bỏ qua bước duyệt của người dùng.
