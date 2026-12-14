import { expect, test } from "@playwright/test";

test("mobile transcript keeps its position and reuses the waiting bubble", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 820 });
  await page.emulateMedia({ reducedMotion: "reduce" });

  let allowSecondReply!: () => void;
  const secondReply = new Promise<void>(resolve => {
    allowSecondReply = resolve;
  });
  let requests = 0;
  const longAnswer = Array.from(
    { length: 22 },
    (_, index) => `Абзац ${index + 1}. Електронні ресурси бібліотеки.`
  ).join("\n\n");

  await page.route("**/api/conversations?**", route =>
    route.fulfill({ json: { items: [], hasMore: false } })
  );
  await page.route("**/api/chat", async route => {
    requests += 1;
    if (requests === 2) await secondReply;
    const answer =
      requests === 1
        ? longAnswer
        : `[Каталог бібліотеки](https://lib-hdak.in.ua/)\n\n${longAnswer}`;
    await route.fulfill({
      contentType: "text/event-stream",
      body: `data: ${JSON.stringify({ text: answer })}\n\ndata: {"done":true}\n\n`,
    });
  });

  await Promise.all([
    page.waitForResponse(response =>
      response.url().includes("/api/conversations?")
    ),
    page.goto("/"),
  ]);
  const input = page.getByRole("textbox", { name: "Напишіть запитання..." });
  const send = page.getByRole("button", { name: "Надіслати повідомлення" });
  const transcript = page.getByTestId("chat-transcript");
  const bubbles = page.getByTestId("chat-message-assistant");
  await input.fill("Перевірка довгого повідомлення");
  await send.click();
  await expect(bubbles.first()).toHaveAttribute("data-state", "message");
  await expect(send).toBeVisible();

  await input.fill("Другий тестовий запит");
  await send.click();
  const bubble = bubbles.last();
  await expect(bubble).toHaveAttribute("data-state", "pending");
  await bubble.evaluate(el => el.setAttribute("data-node-check", "same"));
  await transcript.evaluate(el => {
    el.scrollTop = 80;
  });
  const latest = page.getByRole("button", {
    name: "До останнього повідомлення",
  });
  await expect(latest).toBeVisible();
  const scrollBefore = await transcript.evaluate(el => el.scrollTop);

  allowSecondReply();
  await expect(bubble).toHaveAttribute("data-state", "message");
  await expect(bubble).toHaveAttribute("data-node-check", "same");
  await expect(
    bubble.getByRole("link", { name: "Каталог бібліотеки" })
  ).toBeVisible();
  const dimensions = await transcript.evaluate(el => ({
    top: el.scrollTop,
    overflow: el.scrollWidth - el.clientWidth,
  }));
  expect(Math.abs(dimensions.top - scrollBefore)).toBeLessThanOrEqual(5);
  expect(dimensions.overflow).toBeLessThanOrEqual(1);
  await expect(bubble).toHaveCSS("animation-name", "none");

  await latest.click();
  await expect(latest).toBeHidden();
  await expect
    .poll(() =>
      transcript.evaluate(
        el => el.scrollHeight - el.scrollTop - el.clientHeight
      )
    )
    .toBeLessThanOrEqual(2);
});
