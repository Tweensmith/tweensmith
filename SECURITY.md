# Security

## Reporting a problem

Please do not open a public issue for a security problem. Write to **security@tweensmith.com** with:

- what the problem is and where (component, file, version),
- how to reproduce it,
- what someone could do with it.

You will get a reply within a few days. Once a fix is released, the release notes credit you unless you ask
otherwise.

## What is covered

The components, the shared runtime package, the registry items and the local MCP server in this repository.
The MCP server reads files in this repository and serves them to your coding agent over stdio; it does not
open a network port.

## Supported versions

Fixes go into the latest release.
