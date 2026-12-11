import { describe, it, expect } from "vitest";
import { boloLunchEmail, boloUpdateEmail } from "@/lib/mailer";
import { isAllowedFormUrl } from "@/lib/broadcast";

describe("Bolo & Build update email", () => {
  const m = boloUpdateEmail({ to: "a@b.co", name: "<b>Ravi</b> Kumar", formUrl: "https://forms.gle/abc123" });

  it("welcomes by first name and escapes HTML in the name", () => {
    expect(m.html).toContain("Congratulations, &lt;b&gt;Ravi&lt;/b&gt;! You are in Bolo &amp; Build");
    expect(m.html).not.toContain("<b>Ravi</b>");
  });
  it("congratulates, welcomes to RepoRally, and avoids promising an offline seat", () => {
    expect(m.html).toContain("Congratulations on securing your place");
    expect(m.html).toContain("Welcome to RepoRally");
    expect(m.subject).toMatch(/^Congratulations/);
    expect(m.html).not.toMatch(/you have been selected|you.re selected|your seat is confirmed/i);
  });
  it("has the right date, venue, form link, and no stale details", () => {
    expect(m.html).toContain("Sunday 13 December 2026");
    expect(m.html).toContain("G. Pullaiah College of Engineering and Technology (GPCET), Kurnool");
    expect(m.html).toContain('href="https://forms.gle/abc123"');
    expect(m.html).not.toMatch(/28 Nov|Hyderabad|15:30/);
  });
  it("asks for the form by the deadline, with the online-by-default rule and no late changes", () => {
    expect(m.html).toContain("Friday 11 December, 8:00 pm IST");
    expect(m.subject).toContain("Friday 11 December, 8:00 pm IST");
    expect(m.html).toContain("We will treat you as attending <strong>online</strong>");
    expect(m.html).toContain("no last-minute changes");
  });
  it("uses the RepoRally palette and a banner image hosted on the site", () => {
    expect(m.html).toContain("#C6FF3D");
    expect(m.html).toContain("#7C5CFF");
    expect(m.html).toContain("#0B0820");
    expect(m.html).toMatch(/<img src="https?:\/\/[^"]+\/email\/bolo-and-build-banner\.png"[^>]*alt="Bolo &amp; Build/);
  });
  it("promises only snacks and cool drinks, not meals", () => {
    expect(m.html).toContain("snacks and cool drinks");
    expect(m.html).toContain("Meals are not provided");
    expect(m.html).not.toMatch(/food and logistics|lunch (is|will be) provided/i);
  });
  it("does not promise a submission deadline, and carries the disclaimer", () => {
    expect(m.html).toContain("deadline is announced on the day");
    expect(m.html).toContain("are not sponsors of this event");
  });
  it("falls back to 'there' with no name", () => {
    expect(boloUpdateEmail({ to: "a@b.co", name: "", formUrl: "https://forms.gle/x" }).html).toContain("Congratulations, there!");
  });
});

describe("broadcast form link guard", () => {
  it("accepts Google Forms links", () => {
    for (const u of ["https://forms.gle/abc", "https://docs.google.com/forms/d/e/1FAIpQLS/viewform", "https://forms.google.com/x"]) expect(isAllowedFormUrl(u)).toBe(true);
  });
  it("rejects anything else", () => {
    for (const u of ["http://forms.gle/abc", "https://evil.com/forms.gle", "javascript:alert(1)", "", "not a url", undefined, 5]) expect(isAllowedFormUrl(u as any)).toBe(false);
  });
});

describe("Bolo & Build lunch update email", () => {
  const m = boloLunchEmail({ to: "a@x.com", name: "Ravi Kumar", formUrl: "https://forms.gle/abc" });
  it("announces lunch, snacks and cool drinks at GPCET and welcomes online registrants", () => {
    expect(m.subject).toMatch(/^Lunch is provided/);
    expect(m.html).toContain("lunch, snacks and cool drinks");
    expect(m.html).toContain("Lunch is on us, Ravi");
    expect(m.html).toContain("registered to join online");
    expect(m.html).toContain("GPCET");
    expect(m.html).not.toMatch(/Meals are not provided/);
  });
  it("sets the noon deadline, the online default, and links the form", () => {
    expect(m.html).toContain("Saturday 12 December, 12:00 pm IST");
    expect(m.html).toContain("We will treat you as online");
    expect(m.html).toContain('href="https://forms.gle/abc"');
    expect(m.html).toMatch(/<img src="https?:\/\/[^"]+\/email\/bolo-and-build-banner\.png"/);
  });
  it("escapes the name", () => {
    expect(boloLunchEmail({ to: "a@x.com", name: "<b>X</b>", formUrl: "https://forms.gle/a" }).html).toContain("Lunch is on us, &lt;b&gt;X&lt;/b&gt;");
  });
});
