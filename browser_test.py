"""Run with a disposable Filmin database on localhost. Requires Playwright."""
import os
from uuid import uuid4
from playwright.sync_api import sync_playwright, expect

URL = os.getenv("FILMIN_URL", "http://127.0.0.1:8080")
nonce = uuid4().hex[:12]


def fill(page, **fields):
    for key, value in fields.items():
        page.locator(f'dialog [name="{key}"]').fill(value)


def click(page, label):
    page.get_by_role("button", name=label, exact=True).click()


def register(page, name):
    click(page, "New to Filmin? Create account")
    fill(page, name=name, role="Director", email=name+nonce+"@example.org",
         password="demo-"+nonce)
    click(page, "Create account")


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROME"))
    creator = browser.new_page()
    actor = browser.new_page(viewport={"width": 390, "height": 850})
    errors = []
    for page in (creator, actor):
        page.set_default_timeout(5000)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(URL)
        expect(page.locator("#search")).to_be_visible()
        assert page.evaluate("document.body.scrollWidth <= innerWidth")
        assert page.locator(".chip").evaluate_all(
            "buttons => buttons.every(b => b.scrollWidth <= b.clientWidth + 1)")
    click(creator, "Post a role")
    register(creator, "Ravi")
    fill(creator, title=nonce, role="Actor", location="Chennai",
         description="A new drama", pay="Paid", deadline="2099-01-01")
    click(creator, "Publish role")
    click(creator, "Edit role")
    fill(creator, role="Lead actor")
    click(creator, "Save changes")
    expect(creator.locator("main h2").first).to_have_text("Lead actor")
    actor.locator("[name=keyword]").fill(nonce)
    click(actor, "Search")
    actor.get_by_text(nonce, exact=True).click()
    click(actor, "Apply now")
    register(actor, "Neha")
    fill(actor, message="My audition", reel="https://example.org/reel")
    click(actor, "Submit application")
    expect(actor.locator(".SUBMITTED")).to_be_visible()
    click(actor, "Save role")
    expect(actor.locator(".buttons")).to_contain_text("Remove from saved")
    actor.get_by_text("Saved", exact=True).click()
    expect(actor.locator(".card")).to_contain_text(nonce)
    creator.reload()
    click(creator, "Shortlist")
    creator.on("dialog", lambda dialog: dialog.accept())
    click(creator, "Accept")
    expect(creator.locator(".ACCEPTED")).to_be_visible()
    actor.get_by_text("My applications", exact=True).click()
    expect(actor.locator(".ACCEPTED")).to_be_visible()
    click(creator, "Close role")
    expect(creator.locator(".Closed")).to_be_visible()
    assert not errors, errors
    print("Desktop creator and mobile applicant passed")
    browser.close()
