// 自包含的 C 展示实现（也可按 C++ 编译）。入口由已校验的演示输入调用。
// @ 标记为稳定行 ID，展示时移除；无标记的辅助行仍完整保留。
export const OPTIMAL_SOURCE = `
typedef struct { long long weight; int left, right; } MergeNode;
MergeNode merge_nodes[128];
int merge_count;
void queue_sort(int q[], int n) {
  for (int i = 1; i < n; i++) {
    int node = q[i];
    long long weight = merge_nodes[node].weight;
    int j = i;
    while (j > 0) {
      int previous = q[j - 1];
      long long previousWeight = merge_nodes[previous].weight;
      if (previousWeight < weight || (previousWeight == weight && previous <= node)) {
        break;
      }
      q[j] = previous;
      --j;
    }
    q[j] = node;
  }
}
/* n<=64; nonnegative safe weights and safe total cost checked by caller. */
long long optimal_merge(const long long weights[], int n, int *root) {
  int q[64];
  int count = n;
  long long cost = 0;
  merge_count = n;
  for (int i = 0; i < n; i++) {
    merge_nodes[i].weight = weights[i];
    merge_nodes[i].left = -1;
    merge_nodes[i].right = -1;
    q[i] = i;
  }
  queue_sort(q, count); /*@init*/
  while (count > 1) {
    int left = q[0];
    int right = q[1]; /*@select*/
    for (int i = 2; i < count; i++) {
      q[i - 2] = q[i];
    }
    count -= 2;
    int parent = merge_count++;
    merge_nodes[parent].weight = merge_nodes[left].weight + merge_nodes[right].weight;
    merge_nodes[parent].left = left;
    merge_nodes[parent].right = right;
    cost += merge_nodes[parent].weight; /*@merge*/
    q[count++] = parent;
    queue_sort(q, count);
  }
  *root = count ? q[0] : -1;
  return cost; /*@done*/
}
`;
export const MULTIWAY_SOURCE = `
typedef struct { long long values[128]; int length; } Run;
/* <=32 sorted runs, <=128 items total, 2<=k<=32. */
int multiway_merge(Run runs[], int count, int k, Run *result) {
  Run next[32];
  int pass = 0;
  int kept = 0; /*@init*/
  for (int i = 0; i < count; i++) {
    if (runs[i].length == 0) {
      continue; /*@skip-empty*/
    }
    runs[kept++] = runs[i];
  }
  count = kept;
  while (count > 1) {
    ++pass; /*@pass-start*/
    int outCount = 0;
    for (int start = 0; start < count; start += k) {
      int size = count - start < k ? count - start : k;
      int pos[32] = {0};
      Run *out = &next[outCount];
      out->length = 0;
      for (;;) {
        int selected = -1;
        long long smallest = 0;
        for (int j = 0; j < size; j++) {
          Run *run = &runs[start + j];
          if (pos[j] == run->length) {
            continue;
          }
          long long value = run->values[pos[j]];
          if (selected < 0 || value < smallest) {
            selected = j; /*@select*/
            smallest = value;
          }
        }
        if (selected < 0) {
          break;
        }
        out->values[out->length++] = smallest; /*@output*/
        ++pos[selected];
      }
      ++outCount; /*@run-end*/
    }
    for (int i = 0; i < outCount; i++) {
      runs[i] = next[i];
    }
    count = outCount; /*@pass-end*/
  }
  result->length = 0;
  if (count > 0) {
    *result = runs[0];
  }
  return pass; /*@done*/
}
`;
export const REPLACEMENT_SOURCE = `
typedef struct { long long value; int index, frozen; } BufferItem;
typedef struct { long long values[128]; int length; } Run;
/* n<=128, 1<=capacity<=64; original index breaks equal-value ties. */
int replacement_selection(const long long input[], int n, int capacity, Run runs[]) {
  BufferItem buf[64];
  int used = 0;
  int read = 0;
  int run = 0;
  runs[0].length = 0; /*@init*/
  while (read < n && used < capacity) {
    buf[used].value = input[read]; /*@load*/
    buf[used].index = read++;
    buf[used++].frozen = 0;
  }
  while (used > 0) {
    int best = -1;
    for (int i = 0; i < used; i++) {
      if (buf[i].frozen) {
        continue;
      }
      if (best < 0 || buf[i].value < buf[best].value ||
          (buf[i].value == buf[best].value && buf[i].index < buf[best].index)) {
        best = i;
      }
    }
    if (best < 0) {
      ++run; /*@run-end*/
      runs[run].length = 0;
      for (int i = 0; i < used; i++) {
        buf[i].frozen = 0; /*@new-run*/
      }
      continue;
    }
    long long last = buf[best].value;
    runs[run].values[runs[run].length++] = last; /*@output*/
    if (read < n) {
      buf[best].value = input[read];
      buf[best].index = read++;
      if (buf[best].value < last) {
        buf[best].frozen = 1; /*@freeze*/
      } else {
        buf[best].frozen = 0; /*@activate*/
      }
    } else {
      buf[best] = buf[--used];
    }
  }
  return n > 0 ? run + 1 : 0; /*@done*/
}
`;
export const BTREE_SOURCE = `
typedef struct { long long keys[16]; int count, child[17], leaf; } BNode;
BNode bnodes[128];
int bcount, broot, degree;

int bnew(int leaf) {
  int id = bcount++;
  bnodes[id].count = 0;
  bnodes[id].leaf = leaf;
  return id;
}

int btree_search(int p, long long key) {
  while (p >= 0) {
    int i = 0;
    while (i < bnodes[p].count && key > bnodes[p].keys[i]) { /*@compare*/
      ++i;
    }
    if (i < bnodes[p].count && key == bnodes[p].keys[i]) {
      return p; /*@found*/
    }
    if (bnodes[p].leaf) {
      break;
    }
    p = bnodes[p].child[i]; /*@descend*/
  }
  return -1; /*@not-found*/
}

void bsplit(int p, int i) {
  int y = bnodes[p].child[i];
  int z = bnew(bnodes[y].leaf);
  long long middle = bnodes[y].keys[degree - 1];
  bnodes[z].count = degree - 1;
  for (int j = 0; j < degree - 1; j++) {
    bnodes[z].keys[j] = bnodes[y].keys[j + degree];
  }
  if (!bnodes[y].leaf) {
    for (int j = 0; j < degree; j++) {
      bnodes[z].child[j] = bnodes[y].child[j + degree];
    }
  }
  bnodes[y].count = degree - 1;
  for (int j = bnodes[p].count; j > i; j--) {
    bnodes[p].child[j + 1] = bnodes[p].child[j];
    bnodes[p].keys[j] = bnodes[p].keys[j - 1];
  }
  bnodes[p].child[i + 1] = z;
  bnodes[p].keys[i] = middle; /*@split*/
  ++bnodes[p].count;
}

/* n<=64, 2<=t<=8; duplicates ignored before any split. */
int btree_build(const long long keys[], int n, int t) {
  bcount = 0;
  broot = -1;
  degree = t; /*@init*/
  for (int a = 0; a < n; a++) {
    long long key = keys[a];
    if (btree_search(broot, key) >= 0) {
      continue; /*@duplicate*/
    }
    if (broot < 0) {
      broot = bnew(1);
    }
    if (bnodes[broot].count == 2 * degree - 1) {
      int newRoot = bnew(0);
      bnodes[newRoot].child[0] = broot;
      broot = newRoot;
      bsplit(newRoot, 0);
    }
    int p = broot;
    while (!bnodes[p].leaf) {
      int i = 0;
      while (i < bnodes[p].count && key > bnodes[p].keys[i]) { /*@insert-descend*/
        ++i;
      }
      if (bnodes[bnodes[p].child[i]].count == 2 * degree - 1) {
        bsplit(p, i);
        if (key > bnodes[p].keys[i]) {
          ++i;
        }
      }
      p = bnodes[p].child[i];
    }
    int i = bnodes[p].count;
    while (i > 0 && key < bnodes[p].keys[i - 1]) {
      bnodes[p].keys[i] = bnodes[p].keys[i - 1];
      --i;
    }
    bnodes[p].keys[i] = key; /*@insert*/
    ++bnodes[p].count;
  }
  return broot; /*@done*/
}
`;
export const BPLUS_SOURCE = `
typedef struct { long long keys[4]; int count, child[5], leaf, next; } BPNode;
BPNode bp[128];
int bpcount, bproot;

int bpnew(int leaf) {
  int p = bpcount++;
  bp[p].count = 0;
  bp[p].leaf = leaf;
  bp[p].next = -1;
  return p;
}

long long bpmin(int p) {
  while (!bp[p].leaf) {
    p = bp[p].child[0];
  }
  return bp[p].keys[0];
}

void bprefresh(int p) {
  if (p < 0 || bp[p].leaf) {
    return;
  }
  for (int i = 0; i <= bp[p].count; i++) {
    bprefresh(bp[p].child[i]);
  }
  for (int i = 0; i < bp[p].count; i++) {
    bp[p].keys[i] = bpmin(bp[p].child[i + 1]);
  }
}

int bpsearch(long long key) {
  int p = bproot;
  while (p >= 0 && !bp[p].leaf) {
    int i = 0;
    while (i < bp[p].count && key >= bp[p].keys[i]) {
      ++i;
    }
    p = bp[p].child[i]; /*@descend*/
  }
  if (p >= 0) {
    for (int i = 0; i < bp[p].count; i++) {
      if (bp[p].keys[i] == key) {
        return p; /*@found*/
      }
    }
  }
  return -1; /*@not-found*/
}

/* Max 3 children/internal node and 2 keys/leaf; leaf split is 2+1. */
int bplus_build(const long long keys[], int n) {
  bpcount = 0;
  bproot = -1; /*@init*/
  for (int a = 0; a < n; a++) {
    long long key = keys[a];
    if (bpsearch(key) >= 0) {
      continue; /*@duplicate*/
    }
    if (bproot < 0) {
      bproot = bpnew(1);
    }
    int p = bproot;
    int depth = 0;
    int path[64], at[64];
    while (!bp[p].leaf) {
      int i = 0;
      while (i < bp[p].count && key >= bp[p].keys[i]) {
        ++i;
      }
      path[depth] = p;
      at[depth++] = i;
      p = bp[p].child[i]; /*@insert-descend*/
    }
    int i = bp[p].count;
    while (i > 0 && key < bp[p].keys[i - 1]) {
      bp[p].keys[i] = bp[p].keys[i - 1];
      --i;
    }
    bp[p].keys[i] = key; /*@insert*/
    ++bp[p].count;
    bprefresh(bproot);
    while (bp[p].count > 2) {
      int leaf = bp[p].leaf;
      int z = bpnew(leaf);
      if (leaf) {
        bp[z].keys[0] = bp[p].keys[2];
        bp[z].count = 1;
        bp[p].count = 2;
        bp[z].next = bp[p].next;
        bp[p].next = z; /*@split-leaf*/
      } else {
        bp[z].child[0] = bp[p].child[2]; /*@split-internal*/
        bp[z].child[1] = bp[p].child[3];
        bp[z].count = 1;
        bp[p].count = 1;
      }
      int parent;
      if (depth > 0) {
        --depth;
        parent = path[depth];
        i = at[depth];
        for (int j = bp[parent].count + 1; j > i + 1; j--) {
          bp[parent].child[j] = bp[parent].child[j - 1];
        }
        bp[parent].child[i + 1] = z;
        ++bp[parent].count;
      } else {
        parent = bpnew(0);
        bp[parent].count = 1;
        bp[parent].child[0] = p;
        bp[parent].child[1] = z;
        bproot = parent; /*@new-root*/
      }
      bprefresh(bproot);
      p = parent;
    }
  }
  return bproot; /*@done*/
}
`;
