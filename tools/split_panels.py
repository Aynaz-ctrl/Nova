from PIL import Image
SRC='/project/outputs/assets/nava-nine-personalities-collage-7332f5cc.jpg'
img=Image.open(SRC).convert('RGB')
cols=[(14,334),(351,671),(688,1009)]
rows=[(16,337),(352,673),(689,1012)]
names=['scientist','thinker','dark','cool','athlete','artist','musician','chef','explorer']
i=0
for (y0,y1) in rows:
    for (x0,x1) in cols:
        p=img.crop((x0,y0,x1+1,y1+1)).resize((480,480), Image.LANCZOS)
        out=f'/project/assets/nava-personality-{names[i]}.jpg'
        p.save(out, quality=92, optimize=True)
        print(out)
        i+=1
