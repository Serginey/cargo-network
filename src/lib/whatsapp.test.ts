import { describe, expect, it } from "vitest";
import { contactUrl, shareUrl } from "./whatsapp";

describe("whatsapp links", () => {
  it("strips the plus and encodes the text", () => {
    expect(contactUrl("+250788123456", "Hi & bye → Kigali")).toBe(
      "https://wa.me/250788123456?text=Hi%20%26%20bye%20%E2%86%92%20Kigali",
    );
  });
  it("share link carries no number", () => {
    expect(shareUrl("Trucks")).toBe("https://wa.me/?text=Trucks");
  });
});
