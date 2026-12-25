# The matching model

`src/lib/closeness.ts` uses these files to compare your resume with each job.

They come from [potion-base-8M](https://huggingface.co/minishlab/potion-base-8M) by Minish Lab, which is free under the MIT licence. It has a vector of 256 numbers for each of 29,528 word pieces. A text's vector is the average of its pieces.

- `words.txt` has one word piece per line, in the model's order.
- `vectors.bin` has the vectors in the same order, with each number rounded to one byte. That cuts the file from 30 MB to 7.6 MB, and results stay 99.9% the same.

To make them again, download `model.safetensors` and `tokenizer.json` from that page and run:

```python
import json, numpy as np
from safetensors.numpy import load_file

table = load_file("model.safetensors")["embeddings"]
words = json.load(open("tokenizer.json"))["model"]["vocab"]
open("words.txt", "w").write("\n".join(sorted(words, key=words.get)))
np.round(table / np.abs(table).max() * 127).astype(np.int8).tofile("vectors.bin")
```
