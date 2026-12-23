// A stand-in for the AI, so the tests need no key. It plays a fixed list of moves.
// It proves that OUR code works. It says nothing about how clever a real model is.
const idOf = (messages, name) => {
  const line = messages[1].content.split('PAGE NOW:')[1].split('\n').find((l) => /^e\d+ /.test(l) && l.includes(`"${name}"`));
  return line ? line.split(' ')[0] : 'e99';
};

function scripted(moves) {
  const seen = [];
  let turn = 0;
  const model = async (messages) => {
    seen.push(messages.map((m) => m.content).join('\n'));
    const move = moves[Math.min(turn++, moves.length - 1)];
    if (typeof move === 'string') return move;
    const { on, ...rest } = move;
    return JSON.stringify(on ? { ...rest, id: idOf(messages, on) } : rest);
  };
  return { model, seen };
}

const login = (user, pass) => [
  { action: 'fill', on: 'Username', value: user },
  { action: 'fill', on: 'Password', value: pass },
  { action: 'click', on: 'Log in' },
];

module.exports = { scripted, login };
