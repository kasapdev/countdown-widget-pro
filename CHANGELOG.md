# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

## [1.0.1] - 2026-09-06

### Fixed

- The generated embeddable snippet's self-contained countdown script never stopped its `setInterval` tick loop if the target date/time had already passed at the moment the snippet was loaded (a common case — e.g. embedding a countdown for a sale that has since ended). The script called `tick()` once immediately, *before* the `var timer = setInterval(tick, 1000)` assignment ran, so the very first `clearInterval(timer)` call (when already expired) referenced `timer` while it was still `undefined` and did nothing — leaving the interval running forever in the background. Fixed by assigning `timer` before the initial `tick()` call, so an already-expired widget correctly stops ticking right away instead of running an unnecessary timer indefinitely.
