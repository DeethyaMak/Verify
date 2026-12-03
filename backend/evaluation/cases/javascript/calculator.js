export function calculate(request) {
  const expression = request.query.expression;
  return eval(expression);
}
