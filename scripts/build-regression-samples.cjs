"use strict";

const fs = require("fs");
const path = require("path");
const { Document, Packer, Paragraph, TextRun, HeadingLevel } = require("docx");
const bodies = require("./sample-bodies.cjs");
const expectedFiles = require("./regression-expected.cjs");

const ROOT = path.join(__dirname, "..", "samples");
const FLAWED = path.join(ROOT, "presales-flawed");
const GOOD = path.join(ROOT, "presales-good");
const EXPECTED = path.join(ROOT, "expected");

function parasFromText(text) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  return lines.map(
    (line, i) =>
      new Paragraph({
        children: [new TextRun({ text: line || " " })],
        spacing: { after: i < lines.length - 1 ? 60 : 0 },
      })
  );
}

async function writeDocx(outPath, title, bodyText) {
  const doc = new Document({
    sections: [
      {
        properties: {},
        children: [
          new Paragraph({
            heading: HeadingLevel.TITLE,
            children: [new TextRun({ text: title, bold: true })],
          }),
          ...parasFromText(bodyText),
        ],
      },
    ],
  });
  const buf = await Packer.toBuffer(doc);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, buf);
}

function buildNanruiBody() {
  const header = String.raw`项目定制需求确认单（电力能源集成测试样例）

一、基础信息

项目名称：[CLIENT_NR]变电运维配套餐饮与物资联动项目

甲方项目负责人：[CONTACT_1]  电话：[PHONE]

关联工程代号：[PROJ_X]  主数据系统：[SYSTEM_MDM]

二、总则

本文件用于回归测试检测器，共含12条结构化需求，均含 name / description / reason 三字段，正文保留数值与单位以便一致性校验。

`;
  function nanruiName(i) {
    if (i === 4) return "并发用户容量与缓存条目";
    if (i === 7) return "组织人员类别维护";
    return "模块" + i + "配置扩展";
  }
  function nanruiDesc(i) {
    const d = [
      "",
      "后台管理端Web维护基础参数表，列表支持200条/页分页。同一页面提供导出按钮。",
      "移动端App展示设备扫描结果，与Web后台字段一致。",
      "定时任务每日03:00同步主数据，失败写入错误表并告警。",
      "name期望支持200人同时在线，description此处写为会话缓存保留200条连接句柄，超时30秒。",
      "审批流在移动端发起，在Web端终审，两端状态需一致。",
      "创建订单接口需幂等，使用requestId去重；多人同时提交同一单据时需防重复。",
      "人员档案中维护用户类别字典；报表维度使用人员类别统计就餐人数。",
      "库存列表查询展示物料编码与数量，不说明无数据时默认展示与占位文案策略。",
      "当单价大于0且税率等于6%时计算含税金额，公式在服务端统一实现，前后台不含歧义。",
      "网关对单IP限制每秒请求50次，超过返回429状态码。",
      "视频监控接入需在边缘侧安装网络摄像机并回传RTSP流，由现场网络组开通策略。",
      "打印模板宽度58mm，行间距固定，与厨房出品票务场景一致。",
    ];
    return d[i] || "";
  }
  function nanruiReason(i) {
    if (i === 9) return "税率与金额口径已在财务规范中锁死，不含模糊表述。";
    if (i === 11) return "客户要求";
    return "业务背景：配合[PROJ_X]阶段" + Math.ceil(i / 4) + "验收，需与[SYSTEM_MDM]主数据一致。";
  }
  const chunks = [];
  for (let i = 1; i <= 12; i++) {
    chunks.push(
      "\n### 需求 " +
        i +
        "\n\nname：" +
        nanruiName(i) +
        "\n\ndescription：" +
        nanruiDesc(i) +
        "\n\nreason：" +
        nanruiReason(i) +
        "\n"
    );
  }
  const glossary = [
    "长文本块A：高峰餐前接口P95延迟800ms；连接池10-200；日志90天；配置下发120秒；备份全量每日增量每小时；Kafka副本因子3；消费者lag阈值50000；ES按日滚动。",
    "长文本块B：图片上限5MB；取餐码6位；人脸阈值默认78可调82；PDA续航8小时；线缆黄底黑字；PDU双路；接地小于4欧；节假日菜谱提前7天；盘点差异率0.3%。",
    "长文本块C：Webhook重试1/5/30秒；TLS不低于1.2；弱密码字典月更；变更窗口周三22点至周四02点；单测门禁45%；CSV单行512列；幂等键最长64字节。",
    "长文本块D：餐次编码1-4；补贴金额元2位小数；离线缓冲5000笔；FTP被动端口客户指定；NTP偏差100ms内；合规审计日志只追加；WORM禁止覆盖。",
  ].join("\n\n");
  return header + chunks.join("\n") + "\n\n" + glossary;
}

function nanruiLengthPad() {
  const line =
    "回归填充：峰值并发200连接，单接口QPS上限500，缓存TTL300秒，批量同步每批200条，会话超时30分钟，失败重试间隔1秒5秒15秒，断路器错误率阈值50%，线程池核心20最大200，队列长度1000，JVM堆8GB，GC暂停目标200ms，磁盘水位告警80%，证书有效天数剩余30天预警，密钥轮换周期90天，漏洞修复SLA7天，数据保留周期24个月。\n";
  return "\n\n" + line.repeat(85);
}

async function main() {
  fs.mkdirSync(FLAWED, { recursive: true });
  fs.mkdirSync(GOOD, { recursive: true });
  fs.mkdirSync(EXPECTED, { recursive: true });

  const mid = bodies.MID_APPEND.repeat(5);

  await writeDocx(
    path.join(FLAWED, "finance-CLIENT_A-2026-04.docx"),
    "finance-CLIENT_A-2026-04",
    bodies.finance + mid
  );
  await writeDocx(
    path.join(FLAWED, "catering-CLIENT_B-2025-12.docx"),
    "catering-CLIENT_B-2025-12",
    bodies.catering + mid
  );
  await writeDocx(
    path.join(FLAWED, "education-CLIENT_C-2026-01.docx"),
    "education-CLIENT_C-2026-01",
    bodies.education + mid
  );
  await writeDocx(
    path.join(FLAWED, "manufacturing-CLIENT_D-2025-09.docx"),
    "manufacturing-CLIENT_D-2025-09",
    bodies.manufacturing
  );
  await writeDocx(
    path.join(FLAWED, "manufacturing-CLIENT_F-2026-04.docx"),
    "manufacturing-CLIENT_F-2026-04",
    bodies.manufacturingF
  );
  await writeDocx(
    path.join(FLAWED, "education-CLIENT_G-2026-04.docx"),
    "education-CLIENT_G-2026-04",
    bodies.educationG
  );
  await writeDocx(
    path.join(FLAWED, "government-CLIENT_E-2025-11.docx"),
    "government-CLIENT_E-2025-11",
    bodies.government
  );

  const nanruiText = buildNanruiBody() + nanruiLengthPad();
  console.log("nanrui wc_no_space", nanruiText.replace(/\s/g, "").length);
  await writeDocx(path.join(FLAWED, "nanrui-2026-04.docx"), "nanrui-2026-04", nanruiText);

  await writeDocx(path.join(GOOD, "ideal-template-2026.docx"), "ideal-template-2026", bodies.ideal);

  for (const [fname, data] of Object.entries(expectedFiles)) {
    fs.writeFileSync(path.join(EXPECTED, fname), JSON.stringify(data, null, 2), "utf8");
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
