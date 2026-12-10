# Aquafulness Documentation

This folder documents the theory behind Aquafulness: where the idea comes
from, and the perceptual principles — optic flow and kinesthetic movement —
that the design leans on.

This repository (`aqua-wave-dream`, "Aquafulness Core") is the WebGL/three.js
generation of Aquafulness, built with Lovable. It shares its underlying
theory and design intent with the original Godot-based implementation,
[`drsounds/aquafulness-2028`](https://github.com/drsounds/aquafulness-2028),
where this documentation originates; see that repository's own `docs/` for
notes specific to its Godot implementation.

> **Disclaimer:** Everything in these documents describes design intent
> grounded in the personal experience of the project's creator, together with
> generally known perceptual concepts used as design inspiration. **No
> medical claims are made.** Aquafulness is not a medical device or therapy,
> and no statement here about calm, relaxation or well-being should be read
> as a clinically validated outcome.

## Contents

1. **[Background and purpose](01-background-and-purpose.md)**
   The concept of digital bathing, the case study behind the project, the
   *seeding* methodology, the sine-oscillation theory, and the "aquaful"
   state the app tries to induce.

2. **[Optic flow and kinesthetic movement](02-optic-flow-and-kinesthetics.md)**
   How the visualization is designed around visual self-motion: slow
   coherent optic flow, rocking of the whole visual field, and the goal of
   recreating the felt experience of floating in warm water.

3. **[Scientific references](03-references.md)**
   Real, peer-reviewed studies on optic flow, vection, rocking/vestibular
   stimulation and watching water, with Harvard citations and PubMed/DOI
   links, that the design reasoning above draws on.

## Code structure

- **[Apps: the plugin architecture](architecture/apps.md)**
  How features are organized as apps under `src/apps/`, the manifest and
  settings contract, the registry, and the migration plan.
