"""Classes de rue d'une photo : bâti, mur, clôture, ciel, route, trottoir, sol. Deux modèles :
- « upernet » : UperNet ConvNeXt tiny, ADE20K, licence MIT (torch et transformers, sur GitHub) : celui du relevé des teintes, dont la table est publiée ;
- un fichier .onnx de SegFormer Cityscapes (onnxruntime) : essais courts sur place. Sa licence limite l'usage à la recherche et à l'évaluation : jamais pour le relevé publié."""
import numpy as np
from PIL import Image

MOY, EC = np.array([123.675, 116.28, 103.53], np.float32), np.array([58.395, 57.12, 57.375], np.float32)
CLASSES = ("bati", "mur", "ciel", "sol", "cloture", "route", "trottoir")
CITY = dict(bati=(2,), mur=(3,), ciel=(10,), sol=(0, 1, 9), cloture=(4,), route=(0,), trottoir=(1,))
ADE = dict(bati=("building", "house", "skyscraper", "hovel", "tower"), mur=("wall",), ciel=("sky",), sol=("road", "sidewalk", "path", "earth"), cloture=("fence", "railing"), route=("road",), trottoir=("sidewalk",))


class Classes:
    def __init__(self, modele="upernet"):
        self.onnx = modele.endswith(".onnx")
        if self.onnx:
            import onnxruntime as ort
            o = ort.SessionOptions(); o.intra_op_num_threads = 2; self.s = ort.InferenceSession(modele, o, providers=["CPUExecutionProvider"]); self.entree = self.s.get_inputs()[0].name; self.ids = CITY; self.large = {True: 1024, False: 768}
        else:
            import torch
            from transformers import UperNetForSemanticSegmentation
            self.torch = torch; self.n = UperNetForSemanticSegmentation.from_pretrained("openmmlab/upernet-convnext-tiny").eval(); nom = {i: n.split(",")[0].split(";")[0].strip() for i, n in self.n.config.id2label.items()}
            self.ids = {k: tuple(i for i, n in nom.items() if n in v) for k, v in ADE.items()}; self.large = {True: 832, False: 672}
            assert all(self.ids.values()), self.ids

    def __call__(self, im, tour=False):
        """Carte de classes (h/2, l/2) et sa table : self.masque(carte, "route")."""
        l = self.large[tour]; h = max(1, int(round(l * im.height / im.width / 32))) * 32; x = ((np.asarray(im.resize((l, h), Image.BILINEAR), np.float32) - MOY) / EC).transpose(2, 0, 1)[None]
        if self.onnx:
            import cv2
            o = self.s.run(None, {self.entree: x})[0][0]; o = np.stack([cv2.resize(c, (l // 2, h // 2), interpolation=cv2.INTER_LINEAR) for c in o]); return o.argmax(0).astype(np.uint8)
        with self.torch.no_grad():
            o = self.n(pixel_values=self.torch.from_numpy(x.copy())).logits; return self.torch.nn.functional.interpolate(o, size=(h // 2, l // 2), mode="bilinear").argmax(1)[0].numpy().astype(np.uint8)

    def masque(self, carte, *noms):
        return np.isin(carte, sum((self.ids[n] for n in noms), ()))
