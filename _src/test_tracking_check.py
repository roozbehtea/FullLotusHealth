#!/usr/bin/env python3
"""Classifier and payload checks for booking conversion tracking."""
import tracking_check as t

fails = []

def eq(name, got, want):
    if got != want:
        fails.append(f"{name}: {got!r} != {want!r}")
    else:
        print("ok ", name)

eq("todo ads id", t.classify_id("ads_id", "TODO"), "skip")
eq("blank uet", t.classify_id("uet", ""), "skip")
eq("todo label prefix", t.classify_id("ads_label", "TODO-label"), "skip")
eq("sample ads id", t.classify_id("ads_id", "AW-123456789"), "fake")
eq("repeated ads id", t.classify_id("ads_id", "AW-000000000"), "fake")
eq("short ads id", t.classify_id("ads_id", "AW-123"), "fake")
eq("ga id in ads slot", t.classify_id("ads_id", "G-EL9S8KWV52"), "fake")
eq("sample uet", t.classify_id("uet", "12345678"), "fake")
eq("word label", t.classify_id("ads_label", "EXAMPLE01"), "fake")
eq("plausible ads id", t.classify_id("ads_id", "AW-847291063"), "use")
eq("plausible label", t.classify_id("ads_label", "kP9mQx2LwR"), "use")
eq("plausible uet", t.classify_id("uet", "847291063"), "use")

bad = 'gtag("event", "booking_complete", { email: "a@b.com", value: 1 })'
probs = t.check_event_calls(bad, "sample")
eq("email in event call", len(probs), 1)
phone = 'gtag("event", "x", { link_url: "sms:+18182539307" })'
eq("phone in event call", len(t.check_event_calls(phone, "sample")), 1)
clean = 'gtag("event", "book_click", { link_url: "sms" })'
eq("sms without a number", t.check_event_calls(clean, "sample"), [])

if fails:
    raise SystemExit("\n".join(fails))
print(len(fails) == 0 and "tracking check tests passed")
