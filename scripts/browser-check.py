"""Exercise a real local poll and save the submission images. Run against a running app."""
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

shots = Path(__file__).resolve().parents[1] / "docs" / "shots"
shots.mkdir(exist_ok=True)
question = "Which public space should we improve first?"
options = ["The neighbourhood library", "Riverside walking paths", "The community garden"]

with sync_playwright() as p:
    browser = p.chromium.launch(channel=os.environ.get("CHROME_CHANNEL", "chrome"), headless=True, args=["--disable-gpu"])
    page = browser.new_page(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
    page.set_default_timeout(40000)
    errors = []
    page.on("pageerror", lambda err: errors.append(err.name))
    def shot(name, width, height, full=False):
        page.set_viewport_size({"width": width, "height": height})
        page.evaluate("document.fonts.ready")
        if full:
            height = page.evaluate("document.documentElement.scrollHeight")
            page.set_viewport_size({"width": width, "height": height})
        page.evaluate("window.scrollTo(0,0)")
        page.evaluate("new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), name
        page.screenshot(path=str(shots / name), animations="disabled")

    page.goto("http://127.0.0.1:5191")
    page.get_by_role("button", name="Create poll").click()
    page.get_by_label("Poll question").fill(question)
    page.get_by_label("Ballot options").fill("\n".join(options))
    shot("create-375.png", 375, 812, True)
    shot("create-1440.png", 1440, 900)
    page.get_by_role("button", name="Create poll", exact=True).click()
    expect(page.get_by_role("heading", name=question)).to_be_visible()
    poll = page.get_by_label("View poll").input_value()

    page.get_by_role("radio", name=options[0], exact=False).check()
    page.get_by_role("button", name="Seal & cast ballot").click()
    expect(page.get_by_text("1 ballot cast, counts hidden.")).to_be_visible()
    expect(page.get_by_text("Browser encrypted", exact=False)).to_be_visible()
    shot("encryption-1440.png", 1440, 900, True)
    page.get_by_label("Voter", exact=True).select_option("Bob")
    page.get_by_role("radio", name=options[2], exact=False).check()
    expect(page.get_by_text("Your private receipt")).to_have_count(0)
    shot("ballot-1440.png", 1440, 900)
    shot("featured-16x9.png", 1600, 900)
    shot("ballot-375.png", 375, 812, True)
    page.get_by_role("button", name="Seal & cast ballot").click()
    expect(page.get_by_text("2 ballots cast, counts hidden.")).to_be_visible()
    page.get_by_role("button", name="Try to peek as organiser").click()
    expect(page.get_by_text("NotAllowed ·", exact=False)).to_be_visible()
    page.get_by_role("button", name="Advance to closing block").click()
    page.get_by_role("button", name="Close & reveal").click()
    expect(page.get_by_role("heading", name="Final result")).to_be_visible(timeout=150000)
    expect(page.locator(".receipts details")).to_have_count(3)
    assert page.locator(".totals b").all_text_contents() == ["1", "0", "1"]
    page.get_by_role("button", name="Unseal my ballot").click()
    expect(page.get_by_text("You voted for " + options[2] + ".")).to_be_visible(timeout=60000)
    page.locator(".receipts summary").first.click()
    shot("reveal-375.png", 375, 812, True)
    shot("reveal-1440.png", 1440, 900, True)
    page.get_by_label("Voter", exact=True).select_option("Alice")
    expect(page.get_by_text("You voted for " + options[2] + ".")).to_have_count(0)
    page.get_by_role("button", name="Unseal my ballot").click()
    expect(page.get_by_text("You voted for " + options[0] + ".")).to_be_visible()
    assert not errors, errors
    print(f"Poll {poll}: two browser ballots, organiser refused, counts 1/0/1, three signer receipts, both voters unsealed their own ballots.")
    browser.close()
