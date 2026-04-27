/**
 * LLM 模型配置
 * 集中管理所有可用的 LLM 模型选项
 */

// 可用的 LLM 模型列表
export const AVAILABLE_LLM_MODELS = [
    'GPT-4o',
    'Claude Sonnet 4.5',
    'Claude Opus 4.5',
    'Gemini 2.5 Pro',
    'GPT-5.1 Codex',
    'GPT-5.1 Codex Max',
    'GPT-5.2',
    'GPT-5.2 Codex'
] as const;

// LLM 模型类型
export type LLMModel = typeof AVAILABLE_LLM_MODELS[number];

// 默认 LLM 模型
export const DEFAULT_LLM_MODEL: LLMModel = 'Claude Sonnet 4.5';

// 模型名称映射（用于 API 调用）
export const LLM_MODEL_API_MAPPING: Record<LLMModel, string> = {
    'GPT-4o': 'gpt-4o',
    'Claude Sonnet 4.5': 'claude-sonnet-4.5',
    'Claude Opus 4.5': 'claude-opus-4.5',
    'Gemini 2.5 Pro': 'gemini-2.5-pro',
    'GPT-5.1 Codex': 'gpt-5.1-codex',
    'GPT-5.1 Codex Max': 'gpt-5.1-codex-max',
    'GPT-5.2': 'gpt-5.2',
    'GPT-5.2 Codex': 'gpt-5.2-codex'
};

/**
 * 验证 LLM 模型是否有效
 */
export function isValidLLMModel(model: string): model is LLMModel {
    return AVAILABLE_LLM_MODELS.includes(model as LLMModel);
}

/**
 * 获取模型的 API 名称
 */
export function getModelApiName(model: LLMModel): string {
    return LLM_MODEL_API_MAPPING[model];
}
