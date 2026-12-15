# Governance

Provenance Tracker is an independent open-source project, started at Origen Story. It is maintained by Matt Ford, its **one maintainer**. There is no second reviewer and no committee. This page says how decisions are made while that is so, and how it could change.

## Who decides

The maintainer decides what is merged, what is planned, and when a release is made. Only the maintainer merges into `main`, which is protected: a change arrives as a pull request, with every commit signed off and CI green ([CONTRIBUTING.md](CONTRIBUTING.md)).

With one person reviewing, replies are best effort. A pull request that is small, explains itself and follows the rules in CONTRIBUTING.md is the quickest to review.

## How decisions are recorded

Decisions that shape the code are written down in [docs/decisions.md](docs/decisions.md), numbered and dated, each with its reasons. Anyone can propose one: in a pull request, by adding the entry with the change, or in an issue. An entry is never rewritten afterwards. A later decision that changes it is a new entry that says which one it supersedes or amends, so the log shows what was decided, when, and why, including the decisions that were later reversed.

Planned work that anyone can pick up is in the [issues](https://github.com/Origen-Story/provenance-tracker/issues). What is planned but waits on a decision, an expert conversation, a new format or real use is in [docs/planned-features.md](docs/planned-features.md).

## Disagreements

Say so in the pull request or issue, with your reasons. The maintainer reads them, answers, and makes the call; when the call shapes the code, its reasons go in the decisions log, where anyone can later point to them and propose a new entry if things change.

The project is Apache-2.0 licensed: if you need it to go a different way, you are free to fork it. Behavior that breaks the [code of conduct](CODE_OF_CONDUCT.md) is handled under that document, not here.

## Becoming a maintainer

There is no fixed path yet, because there has been no one to take it. The likely one: someone who has contributed good changes over a period, has reviewed other people's pull requests helpfully, and knows the decisions log, is invited by the maintainer. Adding a maintainer is itself a decision entry, and this page is rewritten at that point to say how two or more maintainers decide together.

## Security

Security reports go to the maintainer privately, as [SECURITY.md](SECURITY.md) describes.

## The name and logo

The code is licensed under the Apache License 2.0 and the specification text in `spec/` under CC BY 4.0. Neither covers the Origen Story name and logo, or the Provenance Tracker logo and tab icon; the origin colors and the spectrum strip as the interface uses them are part of the code and free to use. [NOTICE](NOTICE) says exactly what is reserved.
