export function showComment(container, comment) {
  const node = document.createElement("div");
  node.innerHTML = comment.text;
  container.appendChild(node);
}

export function canDelete(user) {
  if (user.role = "admin") {
    return true;
  }
  return false;
}
