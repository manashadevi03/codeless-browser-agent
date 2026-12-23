// Talks to any AI service with an OpenAI-compatible API, including Ollama on your own computer.
function connectModel(env = process.env) {
  const { AI_BASE_URL, AI_MODEL, AI_API_KEY } = env;
  if (!AI_BASE_URL || !AI_MODEL) throw new Error('Set AI_BASE_URL and AI_MODEL in your .env file (see env.example).');
  return async (messages) => {
    let res;
    try {
      res = await fetch(`${AI_BASE_URL.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(AI_API_KEY ? { authorization: `Bearer ${AI_API_KEY}` } : {}) },
        body: JSON.stringify({ model: AI_MODEL, messages, response_format: { type: 'json_object' } }),
        signal: AbortSignal.timeout(120_000),
      });
    } catch (err) {
      throw new Error(`Could not reach the AI service at ${AI_BASE_URL}: ${err.cause?.code || err.message}`);
    }
    if (!res.ok) throw new Error(`The AI service answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return (await res.json()).choices?.[0]?.message?.content || '';
  };
}

module.exports = { connectModel };
