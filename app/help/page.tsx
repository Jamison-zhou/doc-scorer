/**
 * /help — 业务端使用说明
 *
 * 给售前同事的教学型说明书,6 章节按使用流程组织。
 * 已登录可访问;入口在 TopNav 用户下拉。
 *
 * 截图存放在 public/help-screenshots/help-XX-name.png,
 * 图片缺失时浏览器只显示 alt 文本不影响其他章节阅读。
 */

import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { TopNav } from "@/components/business/TopNav";
import { checkUserDailyQuota } from "@/lib/platform/rateLimit";
import { quotaRemainingValue } from "@/lib/platform/quotaDisplay";

export const metadata = {
  title: "帮助 · doc-scorer",
};

export default async function HelpPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const [quota, profile] = await Promise.all([
    checkUserDailyQuota(session.user.id),
    db.user.findUnique({ where: { id: session.user.id }, select: { avatar_url: true } }),
  ]);

  return (
    <>
      <TopNav
        userName={session.user.name ?? "presales"}
        userEmail={session.user.email ?? ""}
        userRole={session.user.role ?? "presales"}
        userAvatarUrl={profile?.avatar_url}
        quota={{ used: quota.used, limit: quota.limit, remaining: quotaRemainingValue(quota.used, quota.limit) }}
      />
      <main>
        <div style={{ maxWidth: 880, margin: "0 auto", padding: "32px 24px 80px" }}>
          {/* eyebrow */}
          <div className="at-eyebrow" style={{ marginBottom: 6 }}>
            <span className="at-eyebrow-rule" />
            <span>帮助 · 使用说明</span>
          </div>

          <h1 className="at-h1" style={{ marginBottom: 8 }}>
            怎么用 <em className="italic">doc-scorer。</em>
          </h1>
          <p style={{ color: "var(--ink-3)", fontSize: 14, marginBottom: 36, lineHeight: 1.7 }}>
            售前需求确认单 AI 审稿工具的逐步教学。第一次用 5 分钟读完;熟了之后查目录跳着看。
          </p>

          {/* 目录 */}
          <nav
            aria-label="目录"
            style={{
              padding: "18px 22px",
              background: "var(--paper-2, oklch(0.965 0.014 75))",
              border: "1px solid var(--line)",
              borderRadius: 14,
              marginBottom: 40,
            }}
          >
            <div className="at-card-eyebrow" style={{ marginBottom: 10 }}>目录</div>
            <ol style={{ margin: 0, paddingLeft: 20, fontSize: 14, lineHeight: 2, color: "var(--ink-2)" }}>
              <li><a href="#quickstart" style={anchorStyle}>快速上手 (30 秒入门)</a></li>
              <li><a href="#report" style={anchorStyle}>检测报告怎么读</a></li>
              <li><a href="#revision" style={anchorStyle}>修订与验证模式</a></li>
              <li><a href="#history" style={anchorStyle}>历史与对比</a></li>
              <li><a href="#quota" style={anchorStyle}>配额与限制</a></li>
              <li><a href="#faq" style={anchorStyle}>常见问题</a></li>
            </ol>
          </nav>

          {/* §1 快速上手 */}
          <Section id="quickstart" num="01" title="快速上手">
            <p>登录后看到的就是<b>主操作台</b>。三件事:</p>
            <Step n={1} title="拖入或选择 .docx 文件">
              <p>页面正中央的大方框是上传区。把售前同事填好的需求确认单 (.docx) 拖进去,或点击选择文件:</p>
              <Figure src="/help-screenshots/help-02-home.png" alt="业务端首页 — 上传区 + 配额 + 历史卡片" />
              <Note>限 .docx 格式 (Word 2007 以后), 单文件 ≤ 10 MB。</Note>
            </Step>
            <Step n={2} title="等待检测完成">
              <p>上传后系统会自动开始检测,过程分两步:解析文档 → AI 审稿。完成时间因文档长度不同,通常 30 秒-2 分钟。</p>
              <Note>检测期间页面会显示进度,不要关闭。检测完成后会自动跳转到报告页。</Note>
            </Step>
            <Step n={3} title="查看报告">
              <p>检测完成后跳转到报告页,看到评分 + 严重度分布 + 整篇审稿意见:</p>
              <Figure src="/help-screenshots/help-03-report-top.png" alt="报告页顶部 — 评分 75/B 级 + 严重度分布" />
            </Step>
          </Section>

          {/* §2 报告解读 */}
          <Section id="report" num="02" title="检测报告怎么读">
            <p>报告页分三大块:</p>

            <Subhead>① 评分圆环 (左上)</Subhead>
            <p>整体得分 (0-100) + 等级 (A/B/C/D)。等级阈值:</p>
            <ul>
              <li><b>A 优秀</b> ≥ 90 分 — 文档质量很高,可直接用</li>
              <li><b>B 良好</b> 75-89 分 — 有少量小问题,基本可用</li>
              <li><b>C 一般</b> 60-74 分 — 多处问题需修改</li>
              <li><b>D 较差</b> &lt; 60 分 — 建议大改后重新评审</li>
            </ul>
            <Note>分数主要由系统公式给出 (按文档问题密度 + 完整度算), AI 只能微调 ±5 分,所以等级稳定不会乱跳。74 和 75 这种临界分偶尔会跨档 (比如从 C 跳 B), 是正常的, 不是 bug。</Note>

            <Subhead>② 严重度分布 (中上)</Subhead>
            <p>三档问题数量统计:</p>
            <ul>
              <li><b>高 (红色)</b> — 必须改的硬伤,如关键字段缺失、明显错误</li>
              <li><b>中 (橙色)</b> — 建议改的软问题,如表述不清、术语不一致</li>
              <li><b>低 (灰色)</b> — 可忽略的细节</li>
            </ul>

            <Subhead>③ 综合审稿报告 (下方)</Subhead>
            <p>按章节展开的具体问题与建议,每条问题点开能看到:</p>
            <ul>
              <li>原文位置 + 引用</li>
              <li>问题描述</li>
              <li>AI 给的具体改写建议</li>
            </ul>
            <Figure src="/help-screenshots/help-04-d0-themes.png" alt="综合审稿报告区 — D0 主题分组展开后, 看到具体问题与改写建议" />
          </Section>

          {/* §3 修订与验证模式 */}
          <Section id="revision" num="03" title="修订与验证模式">
            <p>看完报告改了文档后,把<b>修改后的版本重新上传</b>,系统会:</p>
            <ol>
              <li>系统通过<b>上一版 run 关联</b>或 URL 参数 <code>?prev=</code> 识别修订版(同文件名更易自动匹配)</li>
              <li>自动进入<b>验证模式</b>:不全篇重新审,只检查上一版的老问题是否被解决</li>
              <li>给出"已解决 X/Y"的进度 + 评分变化</li>
            </ol>

            <Subhead>什么时候不进入验证模式</Subhead>
            <ul>
              <li>文档变化超过 30% (大改) — 系统会弹"建议重新评审"对话框,你可以选验证或重新评审</li>
              <li>上一版没成功完成检测 (失败 / 中断的稿子不能作为修订基线)</li>
              <li>你点了"重新评审"按钮强制全审</li>
            </ul>
            <Note>验证模式只看老问题,不发现新问题。如果你大改了内容,建议主动选"重新评审"。</Note>
          </Section>

          {/* §4 历史与对比 */}
          <Section id="history" num="04" title="历史与对比">
            <p>右上头像下拉点"<b>我的历史</b>"进入历史列表,看到所有以往的稿子:</p>
            <Figure src="/help-screenshots/help-05-history.png" alt="历史页 — 含最新一份卡片 + 列表 + 状态统计" />
            <ul>
              <li>顶部<b>「最新一份」</b>大卡片是上次提交的稿子, 可直接打开报告</li>
              <li>下方<b>统计标签</b>可点击按状态筛选 (全部 / 已完成 / 进行中 / 失败等), URL 会同步 <code>?status=</code></li>
              <li>列表最多显示最近 <b>100 条</b>; 更早记录仍保存在系统中, 如需查询请联系管理员</li>
              <li>列表显示:文件名 / 状态 / 高 中 低问题数 / 总问题数 / 提交时间</li>
              <li>同一份文档的多次修订会按版本顺序聚合 (第 1 版 / 第 2 版 / 第 3 版...)</li>
            </ul>
          </Section>

          {/* §5 配额与限制 */}
          <Section id="quota" num="05" title="配额与限制">
            <Subhead>每日配额</Subhead>
            <p>系统对每个售前账号按日限额 (默认每日 20 次检测)。顶部导航栏 pill 显示今日<b>已用/上限</b>;首页配额卡与<b>账号设置</b>页可查看剩余次数与个人用量。</p>
            <Figure src="/help-screenshots/help-06-me.png" alt="账号设置页 — 头像、密码、今日配额与用量统计" />
            <ul>
              <li>跨日重置 (每日北京时间 00:00 清零)</li>
              <li>用完后当日不能再上传,提示"配额用尽"</li>
              <li>需要临时提额请联系管理员</li>
            </ul>

            <Subhead>账号设置</Subhead>
            <p>右上头像下拉 → <b>账号设置</b>,可更换头像、修改密码,并查看只读个人信息与用量统计。</p>

            <Subhead>文件限制</Subhead>
            <ul>
              <li>仅支持 .docx (Word 2007 以后版本); .doc / .pdf / .txt 暂不支持</li>
              <li>单文件 ≤ 10 MB</li>
              <li>上传前格式/大小校验失败<b>不计入</b>配额;已进入检测流程后失败仍计 1 次</li>
            </ul>
          </Section>

          {/* §6 常见问题 */}
          <Section id="faq" num="06" title="常见问题">
            <Q q="文件解析失败怎么办?">
              <p>常见原因:</p>
              <ul>
                <li>文件不是真 .docx (有时是 .doc 改后缀,或 WPS 导出的非标格式)</li>
                <li>文档加密或带密码保护</li>
                <li>文档损坏</li>
              </ul>
              <p>建议:用 Word 重新另存为 .docx,再上传。</p>
            </Q>
            <Q q="评分 D 是不是说明文档很烂?">
              <p>不一定。评分会根据文档长度和问题密度综合计算,长且问题多的稿子打分会更严格。D 级是提示这份稿子<b>值得回头大改</b>, 不代表内容本身没价值。看清具体的高严重度问题、逐条改完, 往往能升到 B 级以上。</p>
            </Q>
            <Q q="为什么有些问题我标了「误报」, 下次还会复现?">
              <p>误报反馈目前用于改进系统提示词, 不会立刻影响后续检测 (每次检测独立运行, AI 不会"记住"上次的误报标记)。误报反馈会被 PM 团队定期复核, 改进后再批量生效。</p>
            </Q>
            <Q q="可以批量上传多份文档吗?">
              <p>当前只支持单文件上传。如有批量需求请联系管理员。</p>
            </Q>
            <Q q="数据隐私怎么处理?">
              <p>送给 AI 之前, 系统会自动遮蔽手机号 / 座机 / 邮箱 / 身份证号 (这几类敏感信息)。但项目名、客户公司名、报价金额等业务字段不会遮蔽 (因为 AI 需要这些信息才能理解上下文)。详细策略见运维文档。</p>
            </Q>
            <Q q="找不到答案怎么办?">
              <p>联系管理员,或在 <Link href="/about" style={anchorStyle}>关于页</Link> 查看开发者信息。</p>
            </Q>
          </Section>

          {/* 底部链接 */}
          <div style={{ marginTop: 56, textAlign: "center", paddingTop: 28, borderTop: "1px solid var(--line)" }}>
            <Link href="/" style={{ ...anchorStyle, fontSize: 13, fontFamily: "var(--font-mono)" }}>
              ← 返回主操作台
            </Link>
          </div>
        </div>
      </main>
    </>
  );
}

/* ---------- helpers ---------- */

const anchorStyle: React.CSSProperties = {
  color: "var(--terra)",
  textDecoration: "none",
  borderBottom: "1px dotted var(--terra)",
};

function Section({ id, num, title, children }: { id: string; num: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} style={{ marginBottom: 56, scrollMarginTop: 80 }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 14, marginBottom: 18 }}>
        <span
          style={{
            fontFamily: "var(--font-mono)",
            fontSize: 12,
            letterSpacing: "0.16em",
            color: "var(--terra)",
          }}
        >
          §{num}
        </span>
        <h2
          style={{
            fontFamily: "var(--font-display)",
            fontSize: 26,
            fontWeight: 400,
            margin: 0,
            color: "var(--ink)",
            letterSpacing: "-0.01em",
          }}
        >
          {title}
        </h2>
      </div>
      <div style={{ fontSize: 14.5, lineHeight: 1.8, color: "var(--ink-2)" }}>
        {children}
      </div>
    </section>
  );
}

function Subhead({ children }: { children: React.ReactNode }) {
  return (
    <h3
      style={{
        fontFamily: "var(--font-display)",
        fontSize: 17,
        fontWeight: 500,
        margin: "24px 0 8px",
        color: "var(--ink)",
      }}
    >
      {children}
    </h3>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div style={{ display: "flex", gap: 14, marginBottom: 24 }}>
      <span
        style={{
          flexShrink: 0,
          width: 28,
          height: 28,
          borderRadius: 14,
          background: "var(--terra)",
          color: "var(--paper)",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "var(--font-mono)",
          fontSize: 12,
          fontWeight: 600,
          marginTop: 2,
        }}
      >
        {n}
      </span>
      <div style={{ flex: 1 }}>
        <Subhead>{title}</Subhead>
        {children}
      </div>
    </div>
  );
}

function Figure({ src, alt }: { src: string; alt: string }) {
  return (
    <figure style={{ margin: "16px 0", padding: 0 }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        style={{
          width: "100%",
          borderRadius: 10,
          border: "1px solid var(--line)",
          display: "block",
          background: "var(--paper-2)",
        }}
        loading="lazy"
      />
      <figcaption
        style={{
          fontSize: 11.5,
          color: "var(--ink-3)",
          textAlign: "center",
          marginTop: 6,
          fontFamily: "var(--font-mono)",
        }}
      >
        {alt}
      </figcaption>
    </figure>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        margin: "12px 0",
        padding: "10px 14px",
        background: "var(--paper-2)",
        border: "1px solid var(--line)",
        borderLeft: "3px solid var(--terra)",
        borderRadius: 8,
        fontSize: 13,
        color: "var(--ink-2)",
        lineHeight: 1.6,
      }}
    >
      <span style={{ fontFamily: "var(--font-mono)", fontSize: 10.5, letterSpacing: "0.14em", color: "var(--terra)", marginRight: 8 }}>
        提示
      </span>
      {children}
    </div>
  );
}

function Q({ q, children }: { q: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 24, paddingBottom: 18, borderBottom: "1px dashed var(--line)" }}>
      <div style={{ fontWeight: 500, fontSize: 15, color: "var(--ink)", marginBottom: 6 }}>
        问:{q}
      </div>
      <div style={{ color: "var(--ink-2)" }}>{children}</div>
    </div>
  );
}
