"""Parse Bun JUnit for the TypeScript recorder.

PROJECT-POLICY §3.1 necessity: use Python's existing stdlib XML parser for
well-formedness and DTD rejection without introducing an XML package.
"""

import json
import sys
from collections import Counter
from xml.etree import ElementTree


class JUnitTree(ElementTree.TreeBuilder):
    def doctype(self, name, pubid, system):
        raise ValueError("JUnit must not contain a DTD")


OUTCOMES = ("passed", "failures", "errors", "skipped")
CASE_OUTCOMES = {"failure": "failures", "error": "errors", "skipped": "skipped"}
OUTPUT_ELEMENTS = ("system-out", "system-err")


def check_counts(element, counts):
    recorded = {key: counts[key] for key in OUTCOMES if key != "passed"}
    recorded["tests"] = sum(counts.values())
    for key, expected in recorded.items():
        value = element.get(key, "0" if key == "errors" else "")
        if not value.isascii() or not value.isdecimal() or (value.lstrip("0") or "0") != str(expected):
            raise ValueError(f"Inconsistent JUnit {element.tag} {key}")


def check_metadata(element):
    if element.tag in OUTPUT_ELEMENTS and not len(element):
        return
    if element.tag == "properties" and all(child.tag == "property" and not len(child) for child in element):
        return
    raise ValueError("Unexpected JUnit element")


def count_case(case, required):
    name = case.get("name")
    if not name or not name.strip():
        raise ValueError("JUnit testcase is missing a name")
    outcome = "passed"
    for child in case:
        if child.tag in CASE_OUTCOMES and not len(child) and outcome == "passed":
            outcome = CASE_OUTCOMES[child.tag]
        else:
            check_metadata(child)
    if name in required:
        required[name].append(outcome)
    return outcome


def count_suites(root, required):
    stack = [(root, iter(root), Counter())]
    while stack:
        container, children, counts = stack[-1]
        child = next(children, None)
        if child is None:
            if container.text and container.text.strip():
                raise ValueError("Unexpected text in JUnit suite")
            check_counts(container, counts)
            stack.pop()
            if stack:
                stack[-1][2].update(counts)
            continue
        if child.tail and child.tail.strip():
            raise ValueError("Unexpected text in JUnit suite")
        if child.tag == "testsuite":
            stack.append((child, iter(child), Counter()))
        elif child.tag == "testcase" and container.tag == "testsuite":
            counts[count_case(child, required)] += 1
        else:
            check_metadata(child)
    return counts


def report():
    parser = ElementTree.XMLParser(target=JUnitTree())
    root = ElementTree.parse(sys.stdin.buffer, parser=parser).getroot()
    if root.tag != "testsuites":
        raise ValueError("Expected the Bun testsuites document")
    required = {name: [] for name in sys.argv[1:]}
    counts = count_suites(root, required)
    if not counts["passed"] or counts["failures"] or counts["errors"]:
        raise ValueError("Expected successful package-specific JUnit evidence")
    return {
        "tests": {"passed": counts["passed"], "failed": 0, "skipped": counts["skipped"]},
        "requiredCasesPassed": all(outcomes == ["passed"] for outcomes in required.values()),
    }


if __name__ == "__main__":
    try:
        print(json.dumps(report()))
    except (ValueError, ElementTree.ParseError) as error:
        sys.exit(str(error))
