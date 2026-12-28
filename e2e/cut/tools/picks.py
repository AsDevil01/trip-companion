# Which photo for which picture. s1, s2, s3 are the search rounds; the number is the photo's place on the sheet.
import json
s={k:json.load(open(f'/home/claude/photo/{d}/cand.json')) for k,d in ((1,'scout1'),(2,'scout2'),(3,'scout3'),(4,'find'))}
P={
'mumbai':(1,'mumbai',0),'ahmedabad':(2,'ahmedabad',0),'jaipur':(2,'jaipur',3),'amritsar':(2,'amritsar',5),'andaman':(2,'andaman',0),'chikmagalur':(2,'chikmagalur',0),
'coorg':(2,'coorg',11),'darjeeling':(2,'gangtok',12),'gangtok':(2,'gangtok',0),'jaisalmer':(2,'jaisalmer',0),'kanyakumari':(1,'kanyakumari',17),'kashmir':(1,'kashmir',2),
'kodaikanal':(2,'kodaikanal',9),'kutch':(2,'kutch',5),'ladakh':(2,'ladakh',5),'lonavala':(2,'lonavala',13),'mahabaleshwar':(2,'mahabaleshwar',10),'mahabalipuram':(2,'mahabalipuram',2),
'manali':(2,'manali',16),'munnar':(2,'munnar',4),'mysuru':(2,'mysuru',1),'nainital':(2,'nainital',9),'ooty':(2,'ooty',13),'puri':(2,'puri',3),
'rishikesh':(2,'rishikesh',3),'shantiniketan':(2,'shantiniketan',0),'shillong':(2,'shillong',0),'shimla':(2,'shimla',2),'udaipur':(2,'udaipur',5),'varanasi':(2,'varanasi',0),
'varkala':(2,'varkala',10),'wayanad':(2,'wayanad',2),'kathmandu and pokhara':(2,'kathmandu and pokhara',0),'sri lanka':(2,'sri lanka',5),'almaty':(2,'almaty',10),
'bali':(2,'bali',10),'bangkok':(2,'bangkok',13),'egypt':(2,'egypt',0),'japan':(2,'japan',5),'langkawi':(2,'langkawi',10),'london':(2,'london',14),'paris':(2,'paris',0),
'phuket':(2,'phuket',3),'switzerland':(2,'switzerland',6),'turkey':(2,'turkey',6),'vietnam':(2,'vietnam',15),'goa':(2,'any:beach',4),
'any:desert':(2,'jaisalmer',3),'any:snow':(2,'manali',8),'any:heritage':(2,'any:heritage',5),'any:city':(2,'any:city',10),'any:gopuram':(2,'any:gopuram',1),'any:shikhara':(2,'any:shikhara',4),'any:fort':(2,'any:fort',3),
# second round
'bengaluru':(3,'bengaluru',1),'pune':(3,'pune',0),'delhi':(3,'delhi',10),'hyderabad':(3,'hyderabad',10),'chennai':(3,'chennai',15),'kolkata':(3,'kolkata',11),'kochi':(3,'kochi',0),'agra':(3,'agra',12),'alibaug':(3,'alibaug',0),'alleppey':(3,'alleppey',1),'hampi':(3,'hampi',4),
'igatpuri':(3,'igatpuri',13),'jodhpur':(3,'jodhpur',8),'pondicherry':(3,'pondicherry',3),'wild':(3,'wild',1),'bhutan':(3,'bhutan',0),'dubai':(3,'dubai',6),'maldives':(3,'maldives',6),'singapore':(3,'singapore',3),'any:plain':(3,'any:hills',15),'any:hills':(3,'any:hills',1),
'any:beach':(3,'any:beach',4),'any:backwaters':(3,'any:backwaters',2),'gokarna':(3,'gokarna',13),'mussoorie':(2,'mussoorie',11),'yercaud':(2,'yercaud',8),'istanbul':(2,'turkey',11),'konark':(4,'konark',1),'araku valley':(4,'araku valley',1),'vizag':(4,'vizag',1),
'aurangabad':(4,'ellora',10),'ellora':(4,'ellora',16),'ujjain':(4,'ujjain',9),'haridwar':(4,'haridwar',1),'tirupati':(4,'tirupati',1),'lucknow':(4,'lucknow',16),'mathura':(4,'mathura',3),'dharamshala':(4,'dharamshala',6),'rameswaram':(4,'rameswaram',7),'spiti':(4,'spiti',2),'ayodhya':(4,'ayodhya',6),
}
# The part of the photo that is used, where it isn't all of it.
CROP={'alleppey':[0,0,.88,1],'singapore':[.13,0,.775,1],'mussoorie':[0,0,.94,1],'ujjain':[0,0,1,.86],'haridwar':[.05,0,.86,1],'spiti':[.3,0,1,1],'ayodhya':[.12,0,1,.88]}
if __name__=='__main__':
    out={}
    for id,(r,pl,i) in P.items():
        c=s[r][pl][i]; out[id]={'t':c['t'],**({'crop':CROP[id]} if id in CROP else {})}; print(f"{id:22} {c['w']}x{c['h']} {c['lic']:14} {c['by'][:28]:28} {c['t'][5:70]} | {c['desc'][:110]}")
    json.dump(out,open('/home/claude/photo/titles.json','w'),ensure_ascii=False,indent=1)
