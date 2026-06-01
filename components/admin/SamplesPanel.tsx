"use client";

/**
 * SamplesPanel —— /admin/samples 列表 + 跑回归占位 (Client)
 */

import * as React from "react";
import { filterSamples } from "./samplesPanelModel";
import type { SampleCategory, SampleCategoryKey, SampleRow } from "./samplesPanelTypes";
import { SamplesCategoryFilter } from "./SamplesCategoryFilter";
import { SamplesKpiStrip } from "./SamplesKpiStrip";
import { SamplesPanelActions } from "./SamplesPanelActions";
import { SamplesReadinessNotice } from "./SamplesReadinessNotice";
import { SamplesRegressionFootnote } from "./SamplesRegressionFootnote";
import { SamplesTable } from "./SamplesTable";

export type { SampleRow };

interface Props {
  rows: SampleRow[];
  categories: SampleCategory[];
}

export function SamplesPanel({ rows, categories }: Props) {
  const [selectedCategory, setSelectedCategory] = React.useState<SampleCategoryKey>("all");
  const filtered = filterSamples(rows, selectedCategory);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="at-eyebrow" style={{ marginBottom: 6 }}>
            <span className="at-eyebrow-rule" />
            <span>STUDIO · 样本与回归</span>
          </div>
          <h1 className="page-title at-h2" style={{ fontFamily: "var(--font-display)", marginTop: 4 }}>
            样本与回归测试
          </h1>
          <p
            className="page-sub"
            style={{ color: "var(--ink-3)", fontFamily: "var(--font-mono)", fontSize: 11.5 }}
          >
            标准答案样本库 · 周期性回归对比 · 修改样本期望问题后跑一次回归,看检测项有没有退化
          </p>
        </div>
        <SamplesPanelActions />
      </div>

      <SamplesReadinessNotice />
      <SamplesKpiStrip rows={rows} categories={categories} />
      <SamplesCategoryFilter
        selected={selectedCategory}
        rows={rows}
        filtered={filtered}
        categories={categories}
        onSelect={setSelectedCategory}
      />
      <SamplesTable rows={rows} filtered={filtered} selected={selectedCategory} />
      <SamplesRegressionFootnote />
    </div>
  );
}
