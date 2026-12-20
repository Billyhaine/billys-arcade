#!/usr/bin/env python3
"""Summarise token usage for the current agent session, for the usage log in docs/roadmap.md.

Usage:  python3 scripts/session-usage.py [--since ISO_TIMESTAMP] [transcript.jsonl]

Finds the newest session transcript under ${CLAUDE_CONFIG_DIR:-~/.claude}/projects,
and reports processed tokens plus "effective" usage, weighted as: cache reads
x0.1, cache writes x2, output x5, plain input x1. Use --since to count only
part of a session (e.g. from when a phase started). Only reads usage numbers.
"""
import json
import os
import sys
from pathlib import Path


def newest_transcript():
    root = Path(os.environ.get('CLAUDE_CONFIG_DIR') or Path.home() / '.claude') / 'projects'
    files = sorted(root.glob('*/*.jsonl'), key=lambda p: p.stat().st_mtime, reverse=True)
    return files[0] if files else None


def main(argv):
    since = ''
    path = None
    args = iter(argv)
    for a in args:
        if a == '--since':
            since = next(args, '')
        else:
            path = Path(a)
    path = path or newest_transcript()
    if not path or not path.exists():
        print('No transcript found.')
        return 1

    totals = {'input_tokens': 0, 'cache_read_input_tokens': 0, 'cache_creation_input_tokens': 0, 'output_tokens': 0}
    seen = set()
    for line in path.read_text().splitlines():
        try:
            d = json.loads(line)
        except ValueError:
            continue
        msg = d.get('message')
        usage = msg.get('usage') if isinstance(msg, dict) else None
        if d.get('type') != 'assistant' or not usage or msg.get('id') in seen:
            continue
        if since and d.get('timestamp', '') < since:
            continue
        seen.add(msg.get('id'))
        for k in totals:
            totals[k] += usage.get(k) or 0

    processed = sum(totals.values())
    effective = (
        totals['input_tokens']
        + 0.1 * totals['cache_read_input_tokens']
        + 2 * totals['cache_creation_input_tokens']
        + 5 * totals['output_tokens']
    )
    print(f'transcript: {path.name}  (model calls: {len(seen)})')
    print(f'output tokens:      {totals["output_tokens"]:>12,}')
    print(f'cache reads:        {totals["cache_read_input_tokens"]:>12,}')
    print(f'cache writes:       {totals["cache_creation_input_tokens"]:>12,}')
    print(f'plain input:        {totals["input_tokens"]:>12,}')
    print(f'processed total:    {processed:>12,}')
    print(f'effective usage:    {effective:>12,.0f}   (weighted; compare phases with this)')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
