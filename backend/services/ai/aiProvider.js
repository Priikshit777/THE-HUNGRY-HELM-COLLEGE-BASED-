/**
 * AI Provider Abstraction Layer
 * Supports configurable LLM providers via environment variables
 * Falls back to deterministic rule-based recommendations when no API key is configured
 */

class AIProvider {
  constructor() {
    this.provider = process.env.AI_PROVIDER || 'fallback';
    this.apiKey = process.env.AI_API_KEY || '';
    this.model = process.env.AI_MODEL || 'gpt-3.5-turbo';
    this.baseUrl = process.env.AI_BASE_URL || 'https://api.openai.com/v1';
    this.initialized = false;
  }

  /**
   * Initialize the provider (for providers that need setup)
   */
  async initialize() {
    if (this.provider !== 'fallback' && !this.apiKey) {
      console.warn('⚠️  AI_PROVIDER set but no AI_API_KEY configured. Falling back to rule-based engine.');
      this.provider = 'fallback';
    }
    this.initialized = true;
  }

  /**
   * Generate chat completion
   * @param {Array} messages - Array of {role, content} messages
   * @param {Object} options - Optional parameters (temperature, maxTokens, etc.)
   * @returns {Promise<string>} - AI response content
   */
  async chatCompletion(messages, options = {}) {
    if (!this.initialized) await this.initialize();

    switch (this.provider.toLowerCase()) {
      case 'openai':
        return this._openaiChatCompletion(messages, options);
      case 'anthropic':
        return this._anthropicChatCompletion(messages, options);
      case 'gemini':
      case 'google':
        return this._geminiChatCompletion(messages, options);
      case 'ollama':
      case 'local':
        return this._ollamaChatCompletion(messages, options);
      case 'fallback':
      default:
        return this._fallbackResponse(messages, options);
    }
  }

  /**
   * OpenAI-compatible API (OpenAI, Together.ai, Groq, etc.)
   */
  async _openaiChatCompletion(messages, options) {
    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`
      },
      body: JSON.stringify({
        model: this.model,
        messages,
        temperature: options.temperature ?? 0.7,
        max_tokens: options.maxTokens ?? 500,
        ...options
      })
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(`OpenAI API error: ${response.status} - ${error.error?.message || response.statusText}`);
    }

    const data = await response.json();
    return data.choices[0]?.message?.content || '';
  }

  /**
   * Anthropic Claude API
   */
  async _anthropicChatCompletion(messages, options) {
    // Convert messages format for Anthropic
    const systemMessage = messages.find(m => m.role === 'system');
    const userMessages = messages.filter(m => m.role !== 'system');

    const response = await fetch(`${this.baseUrl}/v1/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: this.model,
        system: systemMessage?.content || '',
        messages: userMessages.map(m => ({ role: m.role, content: m.content })),
        temperature: options.temperature ?? 0.7,
        max_tokens: options.maxTokens ?? 500
      })
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(`Anthropic API error: ${response.status} - ${error.error?.message || response.statusText}`);
    }

    const data = await response.json();
    return data.content[0]?.text || '';
  }

  /**
   * Google Gemini API
   */
  async _geminiChatCompletion(messages, options) {
    const contents = messages.map(m => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }]
    }));

    const response = await fetch(`${this.baseUrl}/models/${this.model}:generateContent?key=${this.apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents,
        generationConfig: {
          temperature: options.temperature ?? 0.7,
          maxOutputTokens: options.maxTokens ?? 500
        }
      })
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(`Gemini API error: ${response.status} - ${error.error?.message || response.statusText}`);
    }

    const data = await response.json();
    return data.candidates[0]?.content?.parts[0]?.text || '';
  }

  /**
   * Ollama Local API
   */
  async _ollamaChatCompletion(messages, options) {
    const response = await fetch(`${this.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: this.model,
        messages,
        stream: false,
        options: {
          temperature: options.temperature ?? 0.7,
          num_predict: options.maxTokens ?? 500
        }
      })
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(`Ollama API error: ${response.status} - ${error.error || response.statusText}`);
    }

    const data = await response.json();
    return data.message?.content || '';
  }

  /**
   * Deterministic rule-based fallback
   * Does not pretend to be an LLM - clearly labeled as rule-based
   */
  _fallbackResponse(messages, options) {
    // Extract the last user message for context
    const lastUserMsg = [...messages].reverse().find(m => m.role === 'user');
    const userQuery = lastUserMsg?.content || '';

    return `[Rule-based Assistant] I understand you're looking for: "${userQuery}"

I'm currently running in offline mode without an AI provider configured. For intelligent food recommendations, please configure an AI provider by setting:

• AI_PROVIDER=openai (or anthropic, gemini, ollama)
• AI_API_KEY=your_api_key
• AI_MODEL=model_name (optional)
• AI_BASE_URL=api_base_url (optional)

In the meantime, you can use the **Food Discovery** filters to find meals by:
• Budget (Under ₹50, ₹100, ₹150, ₹200)
• Dietary preference (Vegetarian, Vegan, Non-veg, Egg)
• Taste (Spicy, Sweet, Savory, Cheesy, Crispy, Creamy)
• Nutrition (High protein, Low calorie, Low fat, High fiber)
• Outlet

Or try the **Best Value Finder** for budget-based meal combinations.`;
  }

  /**
   * Check if using a real LLM provider
   */
  isRealProvider() {
    return this.provider !== 'fallback' && !!this.apiKey;
  }

  /**
   * Get provider info for display
   */
  getProviderInfo() {
    return {
      provider: this.provider,
      model: this.model,
      isReal: this.isRealProvider(),
      hasApiKey: !!this.apiKey
    };
  }
}

// Singleton instance
const aiProvider = new AIProvider();

module.exports = { AIProvider, aiProvider };