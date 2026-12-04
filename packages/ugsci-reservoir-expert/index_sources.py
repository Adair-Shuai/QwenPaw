# -*- coding: utf-8 -*-
"""Explicitly rebuild a local index; commercial source material stays outside
this repository.
"""

import argparse
import json

from expert import build_index

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--database", required=True)
    parser.add_argument("--manual-root", required=True)
    parser.add_argument("--case-root", required=True)
    parser.add_argument("--version", required=True)
    args = parser.parse_args()
    print(
        json.dumps(
            build_index(
                args.database,
                args.manual_root,
                args.case_root,
                args.version,
            ),
        ),
    )
