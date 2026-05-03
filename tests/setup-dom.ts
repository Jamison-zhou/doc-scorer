// P4 Task 1: jsdom 环境下加载 @testing-library/jest-dom 自定义匹配器
// (toBeInTheDocument / toHaveClass / toHaveTextContent 等)
//
// 仅 .test.tsx 走 jsdom (vitest.config environmentMatchGlobs);.test.ts 仍是 node
// runtime,本文件 import 在 node 下也无害 (只注册 matcher,不操作 DOM)。
import "@testing-library/jest-dom/vitest";
