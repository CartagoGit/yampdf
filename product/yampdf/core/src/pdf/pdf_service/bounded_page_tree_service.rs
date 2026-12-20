//! Shared bounded Pages dictionaries and streaming tree construction.

use crate::contract::errors_constant::{YamPdfError, INVALID_INPUT};
use lopdf::{Dictionary, Object, ObjectId};

pub(super) const TREE_FANOUT: u64 = 128;
const FANOUT: usize = TREE_FANOUT as usize;

pub(super) fn page_tree_dictionary(kids: Vec<Object>, count: i64, parent: Option<ObjectId>) -> Dictionary {
    let mut dictionary = Dictionary::from_iter([
        ("Type", Object::Name(b"Pages".to_vec())),
        ("Kids", Object::Array(kids)),
        ("Count", Object::Integer(count)),
    ]);
    if let Some(parent) = parent {
        dictionary.set("Parent", Object::Reference(parent));
    }
    dictionary
}

struct PageNode {
    id: ObjectId,
    kids: Vec<Object>,
    count: usize,
}

impl PageNode {
    fn new(id: ObjectId) -> Self {
        Self { id, kids: Vec::new(), count: 0 }
    }
}

/// One active node per level, with a reserved root. The maximum possible page
/// count determines the height before any page is emitted, so parent IDs never
/// need to be rewritten. A small document can consequently have unary levels.
pub(super) struct BoundedPageTree {
    levels: usize,
    active: Vec<PageNode>,
    operation: &'static str,
}

impl BoundedPageTree {
    pub(super) fn new(root: ObjectId, max_pages: usize, operation: &'static str) -> Self {
        let mut children = max_pages;
        let mut levels = 1;
        while children > FANOUT {
            children = children.div_ceil(FANOUT);
            levels += 1;
        }
        Self { levels, active: vec![PageNode::new(root)], operation }
    }

    pub(super) fn pages(&self) -> usize {
        self.active[0].count
    }

    /// Includes every partial internal node that will be allocated, excluding
    /// the fixed root. Use the same height as emission when checking budgets.
    pub(super) fn extra_nodes(&self, pages: usize) -> Option<usize> {
        let mut children = pages;
        let mut nodes = 0_usize;
        for _ in 1..self.levels {
            children = children.div_ceil(FANOUT);
            nodes = nodes.checked_add(children)?;
        }
        Some(nodes)
    }

    pub(super) fn push(
        &mut self,
        page: ObjectId,
        mut allocate: impl FnMut() -> Result<ObjectId, YamPdfError>,
        mut emit: impl FnMut(ObjectId, Object) -> Result<(), YamPdfError>,
    ) -> Result<ObjectId, YamPdfError> {
        while self.active.len() < self.levels {
            let id = allocate()?;
            self.active.last_mut().expect("root node").kids.push(Object::Reference(id));
            self.active.push(PageNode::new(id));
        }
        let leaf = self.active.last_mut().expect("leaf node");
        let parent = leaf.id;
        leaf.kids.push(Object::Reference(page));
        for node in &mut self.active {
            node.count = node.count.checked_add(1).ok_or_else(|| {
                YamPdfError::new(INVALID_INPUT, self.operation, "page count overflow")
            })?;
        }
        // A parent whose children are full can close only after its last
        // descendant closes, so every emitted Count is final.
        while self.active.len() > 1 && self.active.last().expect("active node").kids.len() == FANOUT {
            self.emit_last(&mut emit)?;
        }
        Ok(parent)
    }

    pub(super) fn finish(mut self, mut emit: impl FnMut(ObjectId, Object) -> Result<(), YamPdfError>) -> Result<(), YamPdfError> {
        while !self.active.is_empty() {
            self.emit_last(&mut emit)?;
        }
        Ok(())
    }

    fn emit_last(&mut self, emit: &mut impl FnMut(ObjectId, Object) -> Result<(), YamPdfError>) -> Result<(), YamPdfError> {
        let node = self.active.pop().expect("active node");
        let count = i64::try_from(node.count).map_err(|_| {
            YamPdfError::new(INVALID_INPUT, self.operation, "page count does not fit PDF integer")
        })?;
        let parent = self.active.last().map(|node| node.id);
        emit(node.id, Object::Dictionary(page_tree_dictionary(node.kids, count, parent)))
    }
}
