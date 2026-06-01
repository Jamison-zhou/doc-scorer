import { SAMPLES_PANEL_ICONS } from "./SamplesPanelIcons";

export function SamplesPanelActions() {
  return (
    <div className="flex gap8">
      <button className="at-btn btn" type="button" disabled title="回归测试功能待实现">
        {SAMPLES_PANEL_ICONS.refresh} 跑回归
      </button>
      <button className="at-btn at-btn-solid btn primary" type="button" disabled title="样本上传接口待实现">
        {SAMPLES_PANEL_ICONS.plus} 添加样本
      </button>
    </div>
  );
}
