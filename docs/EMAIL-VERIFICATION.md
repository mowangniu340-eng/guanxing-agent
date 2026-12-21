# 观星阁邮箱验证码方案与发信通道

## 选型结论（2026-12-21 查官方）
- 主通道 Resend：免费 3,000/月、100/天硬顶、免绑卡；必须验证发信域 DNS，共享域 onboarding@resend.dev 只能发账号本人。
- 备用 Brevo：免费 300/天，免费版带 logo 页脚；主通道失败/429 时切换。
- 国内兜底阿里云邮件推送：总量免费 2,000 封（每天≤200），之后 ¥2/千封；QQ/163 送达最稳，已有阿里云账号。腾讯 SES 总量免费 1,000 封、须模板审核。
- Cloudflare Email Sending 免费版只能发已验证地址，任意收件人须 Workers Paid $5/月，排除。
- damengmeng.us.ci 虽是免费子域名，但 DNS 在用户 Cloudflare 下，可做 SPF/DKIM/DMARC 验证；风险是信誉/续期，上线前必须实测 QQ/163/Gmail 进收件箱情况，Gmail 过不算数。

## 用户需做（约10分钟，不把密钥发聊天）
1. resend.com 用邮箱注册（免绑卡）。
2. Domains → Add Domain 填 damengmeng.us.ci → 按提示在 Cloudflare DNS 加 DKIM/SPF 记录（Resend 支持 Cloudflare 自动配置时一键）→ 等 Verified；另加 _dmarc TXT: v=DMARC1; p=none;
3. API Keys → Create，权限选 Sending access，复制 Key。
4. 填入位置二选一/都填：Space 管理员后台「发信配置」粘贴（加密入库、只写不回显）；CF: Cloudflare Dashboard → Workers → guanxing → Settings → Variables and Secrets → 新增 Secret 名 MAIL_API_KEY（及可选 BREVO_API_KEY），From 用 MAIL_FROM=noreply@damengmeng.us.ci。
5. 告诉小美「已配置」，小美实测 QQ/163/Gmail 收码、注册、绑邮箱、防刷限频。

## 验证码设计
- 6位数字，10分钟有效，单次使用，只存哈希（SHA-256(email+purpose+code)）。
- purpose: register | bind；绑邮箱变更须验码+当前密码，同邮箱重绑免码。
- 限频：同邮箱+purpose 60秒冷却、1小时≤5、1天≤10；验码错5次作废；CF 端另加 IP 限频 1小时≤20。
- 发送前先过邮箱白名单（QQ/163/Gmail等、拦临时邮箱），不合规不发信，防轰炸烧额度。
- 未配置发信密钥时：发送接口明确报未配置，注册/绑邮箱保持现状可用（不锁死）；配置后自动强制验码。
- 存量账号视为已验证不强制补验；新注册/新绑写入 email_verified_at。

## 来源
Resend pricing/docs、Brevo help、阿里云邮件推送计费、腾讯 SES 文档、Cloudflare Email limits（2026-12-21）。
