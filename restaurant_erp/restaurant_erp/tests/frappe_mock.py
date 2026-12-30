"""Minimal in-memory Frappe v15 test harness for unit-testing business logic without MariaDB."""

import copy
import sys
import types
from datetime import datetime
from types import SimpleNamespace


class ValidationError(Exception):
    pass


class DuplicateEntryError(Exception):
    pass


class _FakeLogger:
    def info(self, *args, **kwargs):
        pass

    def warning(self, *args, **kwargs):
        pass

    def error(self, *args, **kwargs):
        pass


class FakeDoc:
    def __init__(self, data: dict, db):
        self._db = db
        self.docstatus = 0
        self.name = None
        self.items = []
        self.flags = SimpleNamespace(ignore_permissions=False)
        for k, v in data.items():
            if k == "items" and isinstance(v, list):
                self.items = [SimpleNamespace(**row) if isinstance(row, dict) else row for row in v]
            else:
                setattr(self, k, v)

    def append(self, fieldname, row):
        obj = SimpleNamespace(**row) if isinstance(row, dict) else row
        lst = getattr(self, fieldname, None)
        if lst is None:
            lst = []
            setattr(self, fieldname, lst)
        lst.append(obj)
        return obj

    def insert(self):
        return self._db._insert_doc(self)

    def save(self, ignore_permissions=False):
        return self._db._save_doc(self)

    def submit(self):
        return self._db._submit_doc(self)

    def cancel(self):
        return self._db._cancel_doc(self)

    def db_set(self, fieldname, value, update_modified=False):
        setattr(self, fieldname, value)
        self._db.set_value(self.doctype, self.name, fieldname, value, update_modified=update_modified)


class FakeDB:
    def __init__(self):
        self.store = {}
        self.bins = {}
        self._seq = {}
        self._savepoints = {}
        self.commits = 0
        self.rollbacks = 0
        self.on_insert_hook = None
        self.on_submit_hook = None
        self.on_cancel_hook = None
        self.last_sql = None

    def _next_name(self, doctype: str, doc: FakeDoc) -> str:
        if doctype == "Restaurant Table":
            return doc.table_number
        if doctype == "API Idempotency Key":
            return doc.idempotency_key
        prefix_map = {
            "Stock Entry": "MAT-STE-",
            "Purchase Order": "PUR-ORD-",
            "Sales Order": "SAL-ORD-",
            "Sales Invoice": "ACC-SINV-",
            "Table Reservation": "RES-",
        }
        prefix = prefix_map.get(doctype, "DOC-")
        self._seq[doctype] = self._seq.get(doctype, 0) + 1
        return f"{prefix}{self._seq[doctype]:05d}"

    def add(self, doctype: str, name: str, data: dict):
        doc = FakeDoc({"doctype": doctype, "name": name, **data}, self)
        self.store.setdefault(doctype, {})[name] = doc
        return doc

    def set_bin(self, item_code: str, warehouse: str, qty: float):
        self.bins[(item_code, warehouse)] = float(qty)

    def _insert_doc(self, doc: FakeDoc):
        if self.on_insert_hook:
            self.on_insert_hook(doc)
        if not doc.name:
            doc.name = self._next_name(doc.doctype, doc)
        bucket = self.store.setdefault(doc.doctype, {})
        if doc.doctype == "API Idempotency Key" and doc.name in bucket:
            raise DuplicateEntryError(f"Duplicate entry '{doc.name}' for key 'PRIMARY'")
        if doc.doctype == "Purchase Order" and getattr(doc, "custom_idempotency_key", None):
            for existing in bucket.values():
                if getattr(existing, "custom_idempotency_key", None) == doc.custom_idempotency_key:
                    raise DuplicateEntryError(f"Duplicate entry '{doc.custom_idempotency_key}'")
        bucket[doc.name] = doc
        return doc

    def _save_doc(self, doc: FakeDoc):
        self.store.setdefault(doc.doctype, {})[doc.name] = doc
        return doc

    def _submit_doc(self, doc: FakeDoc):
        doc.docstatus = 1
        if doc.doctype == "Stock Entry" and doc.stock_entry_type == "Material Issue":
            for row in doc.items:
                key = (row.item_code, row.s_warehouse)
                self.bins[key] = self.bins.get(key, 0.0) - float(row.qty)
        if doc.doctype == "Purchase Order":
            doc.status = "To Receive and Bill"
        if self.on_submit_hook:
            self.on_submit_hook(doc)
        return doc

    def _cancel_doc(self, doc: FakeDoc):
        doc.docstatus = 2
        if doc.doctype == "Stock Entry" and doc.stock_entry_type == "Material Issue":
            for row in doc.items:
                key = (row.item_code, row.s_warehouse)
                self.bins[key] = self.bins.get(key, 0.0) + float(row.qty)
        if self.on_cancel_hook:
            self.on_cancel_hook(doc)
        return doc

    def exists(self, doctype: str, name):
        if isinstance(name, dict):
            return self.get_value(doctype, name, "name") is not None
        return name in self.store.get(doctype, {})

    def get_value(self, doctype: str, filters, fieldname="name", as_dict=False):
        if doctype == "Bin" and isinstance(filters, dict):
            key = (filters.get("item_code"), filters.get("warehouse"))
            val = self.bins.get(key)
            if fieldname == "actual_qty":
                return val
            return {"actual_qty": val} if as_dict else val

        bucket = self.store.get(doctype, {})
        doc = None
        if isinstance(filters, str):
            doc = bucket.get(filters)
        elif isinstance(filters, dict):
            for candidate in bucket.values():
                if self._matches(candidate, filters):
                    doc = candidate
                    break

        if not doc:
            return None

        if isinstance(fieldname, list):
            result = {f: getattr(doc, f, None) for f in fieldname}
            return SimpleNamespace(**result) if as_dict else [result[f] for f in fieldname]
        val = getattr(doc, fieldname, None)
        return val

    def _matches(self, doc, filters: dict) -> bool:
        for k, v in filters.items():
            actual = getattr(doc, k, None)
            if isinstance(v, list) and len(v) == 2:
                op, target = v
                if op == "!=":
                    if actual == target:
                        return False
                elif op == "in":
                    if actual not in target:
                        return False
                elif op == "not in":
                    if actual in target:
                        return False
                elif op == "<":
                    if actual is None or not (actual < target):
                        return False
            else:
                if actual != v:
                    return False
        return True

    def set_value(self, doctype: str, name: str, fieldname, value=None, update_modified=False):
        doc = self.store.get(doctype, {}).get(name)
        if not doc:
            return
        if isinstance(fieldname, dict):
            for k, v in fieldname.items():
                setattr(doc, k, v)
        else:
            setattr(doc, fieldname, value)

    def savepoint(self, name: str):
        self._savepoints[name] = (
            copy.deepcopy({dt: {k: v for k, v in b.items()} for dt, b in self.store.items()}),
            dict(self.bins),
            dict(self._seq),
        )

    def rollback(self, save_point=None):
        self.rollbacks += 1
        if save_point and save_point in self._savepoints:
            # Re-bind _db reference after deepcopy
            raw_store, bins, seq = self._savepoints.pop(save_point)
            self.store = {}
            for dt, bucket in raw_store.items():
                self.store[dt] = {}
                for k, d in bucket.items():
                    d._db = self
                    self.store[dt][k] = d
            self.bins = bins
            self._seq = seq

    def commit(self):
        self.commits += 1

    def sql(self, query: str, values=None, as_dict=False):
        self.last_sql = (query, values)
        if "FROM `tabAPI Idempotency Key`" in query and values and "key" in values:
            doc = self.store.get("API Idempotency Key", {}).get(values["key"])
            if not doc:
                return []
            row = SimpleNamespace(
                name=doc.name,
                idempotency_key=doc.idempotency_key,
                request_hash=doc.request_hash,
                status=doc.status,
                reference_name=getattr(doc, "reference_name", None),
                http_status_code=getattr(doc, "http_status_code", None),
                response_json=getattr(doc, "response_json", None),
            )
            return [row.__dict__ if as_dict else tuple(row.__dict__.values())]
        return []


def install_frappe_mock():
    """Install a fresh fake ``frappe`` module into ``sys.modules`` and return it."""
    db = FakeDB()
    frappe_mod = types.ModuleType("frappe")
    utils_mod = types.ModuleType("frappe.utils")
    model_mod = types.ModuleType("frappe.model")
    document_mod = types.ModuleType("frappe.model.document")

    class _Dict(dict):
        def __getattr__(self, key):
            return self.get(key)

        def __setattr__(self, key, value):
            self[key] = value

    def _flt(val, precision=None):
        try:
            num = float(val or 0.0)
        except (TypeError, ValueError):
            num = 0.0
        return round(num, int(precision)) if precision is not None else num

    def _get_datetime(val):
        if isinstance(val, datetime):
            return val
        text = str(val).strip().replace("T", " ")
        for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M", "%Y-%m-%d"):
            try:
                return datetime.strptime(text, fmt)
            except ValueError:
                continue
        return datetime.fromisoformat(text)

    def _getdate(val):
        return _get_datetime(val).date()

    def _throw(msg, title=None, exc=ValidationError):
        raise exc(msg)

    def _get_all(doctype, filters=None, fields=None, order_by=None):
        bucket = db.store.get(doctype, {})
        results = []
        for doc in bucket.values():
            if filters and not db._matches(doc, filters):
                continue
            if fields:
                results.append(_Dict({f: getattr(doc, f, None) for f in fields}))
            else:
                results.append(doc)
        return results

    def _new_doc(doctype):
        return FakeDoc({"doctype": doctype}, db)

    def _get_doc(doctype_or_dict, name=None):
        if isinstance(doctype_or_dict, dict):
            return FakeDoc(doctype_or_dict, db)
        doc = db.store.get(doctype_or_dict, {}).get(name)
        if not doc:
            raise ValidationError(f"{doctype_or_dict} {name} not found")
        return doc

    def _whitelist(*args, **kwargs):
        def decorator(fn):
            return fn
        return decorator

    roles_map = {"Administrator": ["System Manager", "Purchase Manager", "Sales Manager", "Stock User"]}

    frappe_mod.db = db
    frappe_mod.ValidationError = ValidationError
    frappe_mod.DuplicateEntryError = DuplicateEntryError
    frappe_mod._ = lambda s: s
    frappe_mod._dict = _Dict
    frappe_mod.throw = _throw
    frappe_mod.msgprint = lambda *args, **kwargs: None
    frappe_mod.log_error = lambda *args, **kwargs: None
    frappe_mod.logger = lambda *args, **kwargs: _FakeLogger()
    frappe_mod.get_all = _get_all
    frappe_mod.get_doc = _get_doc
    frappe_mod.get_cached_doc = _get_doc
    frappe_mod.new_doc = _new_doc
    frappe_mod.whitelist = _whitelist
    frappe_mod.session = SimpleNamespace(user="Administrator")
    frappe_mod.local = SimpleNamespace(response={}, form_dict={})
    frappe_mod.request = None
    frappe_mod.conf = {}
    frappe_mod._roles_map = roles_map
    frappe_mod.get_roles = lambda user=None: roles_map.get(user or frappe_mod.session.user, [])

    utils_mod.flt = _flt
    utils_mod.get_datetime = _get_datetime
    utils_mod.getdate = _getdate
    utils_mod.now_datetime = lambda: datetime(2026, 12, 30, 12, 0, 0)
    utils_mod.today = lambda: "2026-12-30"

    document_mod.Document = FakeDoc

    sys.modules["frappe"] = frappe_mod
    sys.modules["frappe.utils"] = utils_mod
    sys.modules["frappe.model"] = model_mod
    sys.modules["frappe.model.document"] = document_mod

    # Reload restaurant_erp modules cleanly if previously imported with another mock
    for key in list(sys.modules.keys()):
        if key.startswith("restaurant_erp."):
            del sys.modules[key]

    return frappe_mod
